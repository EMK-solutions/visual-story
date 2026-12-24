import { microphoneMessage, openRecording, prepareRecording, UnpreparedRecordingError, type EndReason, type RecordedSound, type RecordingSession } from './recording';

export type RecorderState =
  | { kind: 'idle' }
  | { kind: 'asking' }
  | { kind: 'recording'; seconds: number; level: number }
  | { kind: 'converting' };

/** What the page shows. */
export interface RecorderView {
  state: RecorderState;
  problem: string | null;
  /** What the browser recorded when no sound could be made of it, the oldest first. Each stays until there is a sound of it, or `dropFile`. */
  files: readonly Blob[];
}

export interface RecorderOptions {
  /** `endedBy`: why the recording ended by itself; null: it did not. */
  onRecorded: (sound: RecordedSound, endedBy: EndReason | null) => void;
  /** Then the recording stops and is handed on. */
  maxSeconds: number;
  /** Said when no sound could be made and its file is kept. Left out: the page offers no files, so none is kept, and the words are those of any other failure. */
  fileMessage?: string;
}

export const IDLE_VIEW: RecorderView = { state: { kind: 'idle' }, problem: null, files: [] };

const TICK_MS = 100;
const ENDED_MESSAGES: Record<EndReason, string> = {
  disconnected: 'The microphone was disconnected. The recording so far was kept.',
  failed: 'The recording stopped. What was recorded so far is kept.',
};

/** One microphone, from the browser's question to the sound. `show` gets what changed. */
export class RecorderControl {
  private session: RecordingSession | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private isBusy = false;
  private isAsking = false;
  private files: readonly Blob[] = [];
  /** What was begun in an earlier one is over. */
  private generation = 0;

  constructor(
    public options: RecorderOptions,
    private readonly show: (change: Partial<RecorderView>) => void,
  ) {}

  readonly start = async (): Promise<void> => {
    if (this.isBusy) return;
    this.isBusy = true;
    this.isAsking = true;
    const { generation } = this;
    this.show({ problem: null, state: { kind: 'asking' } });
    let session: RecordingSession;
    try {
      session = await openRecording((reason) => {
        if (generation === this.generation) this.ended(reason);
      }, this.options.maxSeconds);
    } catch (error) {
      if (generation === this.generation) this.rest(microphoneMessage(error));
      return;
    }
    if (generation !== this.generation) return session.cancel();
    this.isAsking = false;
    this.session = session;
    this.show({ state: { kind: 'recording', seconds: 0, level: 0 } });
    this.timer = setInterval(() => this.tick(session), TICK_MS);
  };

  /** Ends the recording and keeps it. While the browser still asks for permission, it takes the request back. */
  readonly stop = (): void => this.finish(null);

  private finish(endedBy: EndReason | null): void {
    if (this.isAsking) {
      // A session that still opens finds a newer generation and is cancelled in `start`.
      this.generation += 1;
      this.rest();
      return;
    }
    const { session } = this;
    if (session === null) return;
    this.session = null;
    this.clearTimer();
    void this.prepare(session.stop(), { endedBy });
  }

  /** Makes the sound of one of `files` once more. */
  readonly prepareFile = (file: Blob): void => {
    if (this.isBusy || !this.files.includes(file)) return;
    this.isBusy = true;
    this.show({ problem: null });
    void this.prepare(prepareRecording(file, this.options.maxSeconds), { file });
  };

  readonly dropFile = (file: Blob): void => {
    this.showFiles(this.files.filter((kept) => kept !== file));
    this.show({ problem: null });
  };

  readonly clearProblem = (): void => this.show({ problem: null });

  /** The page is left, or a hot reload cleans up, which keeps what is shown: any session is cancelled at once, also one that still opens. */
  readonly leave = (): void => {
    this.generation += 1;
    this.clearTimer();
    this.session?.cancel();
    this.session = null;
    this.rest();
  };

  /** `file`: the kept one that the sound is made of. */
  private async prepare(sound: Promise<RecordedSound>, { file, endedBy = null }: { file?: Blob; endedBy?: EndReason | null }): Promise<void> {
    const { generation } = this;
    this.show({ state: { kind: 'converting' } });
    try {
      const made = await sound;
      if (generation !== this.generation) return;
      this.showFiles(this.files.filter((kept) => kept !== file));
      this.rest();
      this.options.onRecorded(made, endedBy);
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof UnpreparedRecordingError) this.keepFile(error);
      else this.rest(microphoneMessage(error));
    }
  }

  private keepFile({ file, cause }: UnpreparedRecordingError): void {
    const { fileMessage } = this.options;
    if (fileMessage !== undefined && !this.files.includes(file)) this.showFiles([...this.files, file]);
    this.rest(fileMessage ?? microphoneMessage(cause));
  }

  private showFiles(files: readonly Blob[]): void {
    this.files = files;
    this.show({ files });
  }

  private ended(reason: EndReason): void {
    this.show({ problem: ENDED_MESSAGES[reason] });
    this.finish(reason);
  }

  private tick(session: RecordingSession): void {
    const seconds = session.elapsedSeconds();
    if (seconds >= this.options.maxSeconds) this.stop();
    else this.show({ state: { kind: 'recording', seconds, level: session.level() } });
  }

  /** Nothing is under way any more; `problem`: why. */
  private rest(problem?: string): void {
    this.isBusy = false;
    this.isAsking = false;
    this.show({ state: { kind: 'idle' }, ...(problem === undefined ? {} : { problem }) });
  }

  private clearTimer(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }
}
