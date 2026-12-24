/** Instead of a page that needs the workspace. In the frame of the sign-in pages. */
export function WorkspaceFailed(): React.JSX.Element {
  return (
    <main className="flex justify-center px-4 py-10 sm:py-20">
      <div className="w-full max-w-sm">
        <p role="alert">Your workspace could not be opened. Try again in a moment.</p>
        {/* An empty address is this page. A full load, so the server asks again. */}
        <a href="" className="mt-4 inline-block underline underline-offset-4">
          Try again
        </a>
      </div>
    </main>
  );
}
