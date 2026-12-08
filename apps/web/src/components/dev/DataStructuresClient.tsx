'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { beyondSlidesStory, validateProject } from '@visual-flow/story-core';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { JsonPanel } from './JsonPanel';
import { StorylineTree } from './StorylineTree';
import { StructureMap, type StructureTab } from './StructureMap';
import { StructureTable } from './StructureTable';
import { elementRows, snapshotRows, speechRows, transitionRows } from './story-structure';

const TABS: StructureTab[] = ['storyline', 'snapshots', 'elements', 'transitions', 'speech', 'json'];
const mono = 'font-mono text-xs';

/** The data model of the "Beyond slides" demo story: its hierarchy, its records, and the raw document. */
export function DataStructuresClient() {
  const t = useTranslations('dataStructures');
  const project = useMemo(() => beyondSlidesStory(), []);
  const validation = useMemo(() => validateProject(project), [project]);
  const [tab, setTab] = useState<StructureTab>('storyline');

  return (
    <div className="w-full space-y-6 p-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-bold tracking-tight">{t('title')}</h1>
          <Badge variant="outline">{t('dev')}</Badge>
          <Badge variant={validation.ok ? 'secondary' : 'destructive'}>
            {validation.ok ? t('valid') : t('invalid', { count: validation.issues.length })}
          </Badge>
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">{t('intro')}</p>
      </header>

      <StructureMap project={project} onOpen={setTab} />

      <Tabs value={tab} onValueChange={(value) => setTab(value as StructureTab)} className="space-y-4">
        <TabsList className="flex-wrap">
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`tabs.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="storyline">
          <StorylineTree project={project} />
        </TabsContent>

        <TabsContent value="snapshots">
          <StructureTable
            rows={snapshotRows(project)}
            rowKey={(row) => row.id}
            columns={[
              { key: 'id', header: t('columns.id'), cell: (row) => row.id, className: mono },
              { key: 'title', header: t('columns.title'), cell: (row) => row.title },
              {
                key: 'kind',
                header: t('columns.kind'),
                cell: (row) => <Badge variant={row.kind === 'key' ? 'default' : 'outline'}>{t(`storyline.${row.kind}`)}</Badge>,
              },
              { key: 'parent', header: t('columns.parent'), cell: (row) => row.parent, className: mono },
              { key: 'camera', header: t('columns.camera'), cell: (row) => row.camera || t('fullFrame'), className: mono },
              { key: 'shown', header: t('columns.shownElements'), cell: (row) => row.shownElements },
              { key: 'beats', header: t('columns.usedBy'), cell: (row) => row.usedBy.join(', '), className: mono },
            ]}
          />
        </TabsContent>

        <TabsContent value="elements">
          <StructureTable
            rows={elementRows(project)}
            rowKey={(row) => row.id}
            columns={[
              { key: 'id', header: t('columns.id'), cell: (row) => row.id, className: mono },
              { key: 'kind', header: t('columns.kind'), cell: (row) => row.kind },
              { key: 'detail', header: t('columns.content'), cell: (row) => row.detail, className: mono },
              { key: 'tone', header: t('columns.tone'), cell: (row) => row.tone },
              { key: 'shown', header: t('columns.shownIn'), cell: (row) => row.shownIn },
            ]}
          />
        </TabsContent>

        <TabsContent value="transitions">
          <StructureTable
            rows={transitionRows(project)}
            rowKey={(row) => row.id}
            columns={[
              { key: 'id', header: t('columns.id'), cell: (row) => row.id, className: mono },
              { key: 'route', header: t('columns.route'), cell: (row) => row.route, className: mono },
              { key: 'seconds', header: t('columns.seconds'), cell: (row) => row.seconds.toFixed(2) },
              { key: 'ease', header: t('columns.ease'), cell: (row) => row.ease },
              { key: 'path', header: t('columns.path'), cell: (row) => row.path },
            ]}
          />
        </TabsContent>

        <TabsContent value="speech">
          <StructureTable
            rows={speechRows(project)}
            rowKey={(row) => row.id}
            columns={[
              { key: 'id', header: t('columns.id'), cell: (row) => row.id, className: mono },
              { key: 'text', header: t('columns.text'), cell: (row) => row.text },
              {
                key: 'seconds',
                header: t('columns.seconds'),
                cell: (row) => (row.isEstimated ? t('estimated', { seconds: row.seconds.toFixed(1) }) : row.seconds.toFixed(1)),
              },
            ]}
          />
        </TabsContent>

        <TabsContent value="json">
          <JsonPanel value={project} fileName={`${project.story.id}.json`} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
