import {
  Calendar,
  CheckSquare,
  FileText,
  FolderKanban,
  HardDrive,
  ListChecks,
  Plus,
  StickyNote,
  Table2,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../utils/cn';
import { Button } from '../ui/Button';
import { Card, CardHeader } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { Input } from '../ui/Input';

type SoloTab = 'overview' | 'notes' | 'lists' | 'tables' | 'calendar';

export function PersonalDashboard() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const {
    personalData,
    scopedData,
    createPersonalNote,
    deletePersonalNote,
    createPersonalChecklist,
    addChecklistItem,
    toggleChecklistItem,
    createPersonalTable,
    addPersonalTableRow,
    createPersonalEvent,
    createPersonalTask,
    togglePersonalTaskStatus,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<SoloTab>('overview');

  // Formulaires Notes
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  // Formulaires Checklists
  const [listTitle, setListTitle] = useState('');
  const [listFirstItem, setListFirstItem] = useState('');
  const [newItemByList, setNewItemByList] = useState<Record<string, string>>({});

  // Formulaires Tableaux
  const [tableTitle, setTableTitle] = useState('');
  const [tableColumnsInput, setTableColumnsInput] = useState(
    'Élément, Statut, Échéance'
  );
  const [newRowByTable, setNewRowByTable] = useState<Record<string, string[]>>({});

  // Formulaires Calendrier
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');

  // Tâche rapide depuis Synthèse
  const [quickTaskTitle, setQuickTaskTitle] = useState('');

  const activeTasksCount = scopedData.tasks.filter(
    (task) => task.status !== 'done'
  ).length;

  const handleAddNote = async (e: FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteContent.trim()) return;
    await createPersonalNote(noteTitle, noteContent);
    setNoteTitle('');
    setNoteContent('');
  };

  const handleAddChecklist = async (e: FormEvent) => {
    e.preventDefault();
    if (!listTitle.trim()) return;
    await createPersonalChecklist(listTitle, listFirstItem);
    setListTitle('');
    setListFirstItem('');
  };

  const handleAddTable = async (e: FormEvent) => {
    e.preventDefault();
    const cols = tableColumnsInput
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    if (!tableTitle.trim() || cols.length === 0) return;
    await createPersonalTable(tableTitle, cols);
    setTableTitle('');
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    await createPersonalEvent(eventTitle, eventDate, eventTime);
    setEventTitle('');
    setEventDate('');
    setEventTime('');
  };

  const handleAddQuickTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    await createPersonalTask(quickTaskTitle, 'À planifier', 'medium');
    setQuickTaskTitle('');
  };

  return (
    <div className="space-y-6">
      {/* KPI Solo */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: t('solo.kpiProjects'),
            value: personalData.projects.length,
            icon: FolderKanban,
            path: '/work',
          },
          {
            label: t('solo.kpiTasks'),
            value: activeTasksCount,
            icon: CheckSquare,
            path: '/work',
          },
          {
            label: t('solo.kpiNotes'),
            value: personalData.notes.length + personalData.checklists.length,
            icon: StickyNote,
            path: null,
          },
          {
            label: t('solo.kpiDocuments'),
            value: personalData.documents.length,
            icon: HardDrive,
            path: '/drive',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => {
                if (kpi.path) navigate(kpi.path);
              }}
              className={cn(
                'flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors dark:border-slate-800 dark:bg-slate-900',
                kpi.path ? 'hover:border-blue-400 cursor-pointer' : 'cursor-default'
              )}
            >
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                  {kpi.value}
                </p>
              </div>
              <Icon className="h-5 w-5 text-blue-700 dark:text-blue-400" />
            </button>
          );
        })}
      </div>

      {/* Onglets d'outils personnels Solo */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
        {(
          [
            { id: 'overview', label: t('solo.tabOverview') },
            { id: 'notes', label: t('solo.tabNotes') },
            { id: 'lists', label: t('solo.tabLists') },
            { id: 'tables', label: t('solo.tabTables') },
            { id: 'calendar', label: t('solo.tabCalendar') },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
              activeTab === tab.id
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Contenu selon onglet */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card padding="md" className="lg:col-span-7 space-y-4">
            <CardHeader
              title={t('solo.kpiTasks')}
              subtitle="Créez et cochez vos tâches personnelles (sauvegarde locale IndexedDB)"
            />
            <form
              onSubmit={(e) => void handleAddQuickTask(e)}
              className="flex flex-col gap-2 sm:flex-row"
            >
              <div className="flex-1">
                <Input
                  placeholder="Ajouter une tâche rapide..."
                  value={quickTaskTitle}
                  onChange={(e) => setQuickTaskTitle(e.target.value)}
                />
              </div>
              <Button
                type="submit"
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
              >
                {t('common.create')}
              </Button>
            </form>

            {personalData.tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="Aucune tâche personnelle enregistrée"
                description="Ajoutez votre première tâche ci-dessus ou créez un projet structuré dans SMART WORK."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {personalData.tasks.slice(0, 6).map((task) => (
                  <li key={task.id} className="flex items-center gap-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={task.status === 'done'}
                      onChange={() => void togglePersonalTaskStatus(task.id)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-700 cursor-pointer"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          'text-sm font-medium truncate',
                          task.status === 'done'
                            ? 'line-through text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        )}
                      >
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {task.dueDate}
                        {task.projectName ? ` · ${task.projectName}` : ''}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card padding="md" className="lg:col-span-5 space-y-4">
            <CardHeader
              title="Accès rapides Mode Solo"
              subtitle="Vos modules opérationnels immédiats"
            />
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => navigate('/drive')}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-blue-500 transition-colors dark:border-slate-800 cursor-pointer"
              >
                <FileText className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    SMART DRIVE (Privé)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Importer, classer et consulter vos fichiers locaux
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/tools')}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-blue-500 transition-colors dark:border-slate-800 cursor-pointer"
              >
                <Wrench className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    SMART TOOLS · Meet & Mail
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Visioconférence WebRTC, messagerie OAuth et connecteurs
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/tools/calendar')}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-blue-500 transition-colors dark:border-slate-800 cursor-pointer"
              >
                <Calendar className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    SMART CALENDAR · Google &amp; Local
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Événements locaux IndexedDB, export .ics et sync Google Calendar
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => navigate('/work')}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 p-3 text-left hover:border-blue-500 transition-colors dark:border-slate-800 cursor-pointer"
              >
                <FolderKanban className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    SMART WORK (Projets Solo)
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Gérer vos projets personnels et livrables
                  </p>
                </div>
              </button>
            </div>

            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
              {t('solo.localStorageNotice')}
            </p>
          </Card>
        </div>
      )}

      {activeTab === 'notes' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card padding="md" className="lg:col-span-5">
            <CardHeader title={t('solo.newNoteTitle')} />
            <form
              onSubmit={(e) => void handleAddNote(e)}
              className="mt-4 space-y-3"
            >
              <Input
                placeholder={t('solo.noteTitlePlaceholder')}
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
              />
              <textarea
                rows={4}
                placeholder={t('solo.noteContentPlaceholder')}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
              <Button
                type="submit"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
              >
                {t('solo.addNote')}
              </Button>
            </form>
          </Card>

          <Card padding="md" className="lg:col-span-7">
            <CardHeader title={t('solo.tabNotes')} />
            <div className="mt-4">
              {personalData.notes.length === 0 ? (
                <EmptyState
                  icon={<StickyNote className="h-5 w-5" />}
                  title="Aucune note enregistrée"
                  description="Ajoutez votre première note personnelle à gauche."
                />
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {personalData.notes.map((note) => (
                    <div
                      key={note.id}
                      className="flex flex-col justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white">
                            {note.title}
                          </p>
                          <button
                            type="button"
                            onClick={() => void deletePersonalNote(note.id)}
                            aria-label={t('common.delete')}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                          {note.content}
                        </p>
                      </div>
                      <p className="mt-3 text-[11px] text-slate-400 tabular-nums">
                        {new Date(note.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'lists' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card padding="md" className="lg:col-span-4">
            <CardHeader title={t('solo.newChecklistTitle')} />
            <form
              onSubmit={(e) => void handleAddChecklist(e)}
              className="mt-4 space-y-3"
            >
              <Input
                placeholder={t('solo.checklistTitlePlaceholder')}
                value={listTitle}
                onChange={(e) => setListTitle(e.target.value)}
              />
              <Input
                placeholder={t('solo.checklistItemPlaceholder')}
                value={listFirstItem}
                onChange={(e) => setListFirstItem(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
              >
                {t('solo.addChecklist')}
              </Button>
            </form>
          </Card>

          <Card padding="md" className="lg:col-span-8">
            <CardHeader title={t('solo.tabLists')} />
            <div className="mt-4 space-y-4">
              {personalData.checklists.length === 0 ? (
                <EmptyState
                  icon={<ListChecks className="h-5 w-5" />}
                  title="Aucune checklist pour le moment"
                  description="Créez une liste de contrôle pour suivre vos étapes."
                />
              ) : (
                personalData.checklists.map((cl) => (
                  <div
                    key={cl.id}
                    className="rounded-xl border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {cl.title}
                    </p>
                    <ul className="mt-3 space-y-2">
                      {cl.items.map((item) => (
                        <li key={item.id} className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={item.done}
                            onChange={() =>
                              void toggleChecklistItem(cl.id, item.id)
                            }
                            className="h-4 w-4 rounded border-slate-300 text-blue-700 cursor-pointer"
                          />
                          <span
                            className={cn(
                              'text-xs',
                              item.done
                                ? 'line-through text-slate-400'
                                : 'text-slate-700 dark:text-slate-300'
                            )}
                          >
                            {item.text}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const text = newItemByList[cl.id] ?? '';
                        if (!text.trim()) return;
                        void addChecklistItem(cl.id, text);
                        setNewItemByList((prev) => ({ ...prev, [cl.id]: '' }));
                      }}
                      className="mt-3 flex gap-2"
                    >
                      <Input
                        placeholder={t('solo.checklistItemPlaceholder')}
                        value={newItemByList[cl.id] ?? ''}
                        onChange={(e) =>
                          setNewItemByList((prev) => ({
                            ...prev,
                            [cl.id]: e.target.value,
                          }))
                        }
                      />
                      <Button type="submit" variant="secondary" size="sm">
                        +
                      </Button>
                    </form>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      )}

      {activeTab === 'tables' && (
        <div className="space-y-4">
          <Card padding="md">
            <CardHeader title={t('solo.newTableTitle')} />
            <form
              onSubmit={(e) => void handleAddTable(e)}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
            >
              <Input
                placeholder={t('solo.tableTitlePlaceholder')}
                value={tableTitle}
                onChange={(e) => setTableTitle(e.target.value)}
              />
              <Input
                placeholder={t('solo.tableColumnsPlaceholder')}
                value={tableColumnsInput}
                onChange={(e) => setTableColumnsInput(e.target.value)}
              />
              <Button
                type="submit"
                size="md"
                leftIcon={<Table2 className="h-4 w-4" />}
              >
                {t('solo.addTable')}
              </Button>
            </form>
          </Card>

          {personalData.tables.length === 0 ? (
            <Card padding="md">
              <EmptyState
                icon={<Table2 className="h-5 w-5" />}
                title="Aucun tableau personnel"
                description="Créez un mini-tableur structuré ci-dessus pour organiser vos suivis."
              />
            </Card>
          ) : (
            personalData.tables.map((tbl) => {
              const draftRow =
                newRowByTable[tbl.id] ?? tbl.columns.map(() => '');
              return (
                <Card key={tbl.id} padding="md">
                  <CardHeader title={tbl.title} />
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800">
                          {tbl.columns.map((col) => (
                            <th
                              key={col}
                              className="px-3 py-2 font-semibold text-slate-600 dark:text-slate-300"
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {tbl.rows.map((row, idx) => (
                          <tr key={idx}>
                            {tbl.columns.map((_, cIdx) => (
                              <td
                                key={cIdx}
                                className="px-3 py-2 text-slate-800 dark:text-slate-200"
                              >
                                {row[cIdx] ?? '—'}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (draftRow.every((cell) => !cell.trim())) return;
                      void addPersonalTableRow(tbl.id, draftRow);
                      setNewRowByTable((prev) => ({
                        ...prev,
                        [tbl.id]: tbl.columns.map(() => ''),
                      }));
                    }}
                    className="mt-3 flex flex-wrap gap-2"
                  >
                    {tbl.columns.map((col, idx) => (
                      <div key={col} className="min-w-[140px] flex-1">
                        <Input
                          placeholder={col}
                          value={draftRow[idx] ?? ''}
                          onChange={(e) => {
                            const updated = [...draftRow];
                            updated[idx] = e.target.value;
                            setNewRowByTable((prev) => ({
                              ...prev,
                              [tbl.id]: updated,
                            }));
                          }}
                        />
                      </div>
                    ))}
                    <Button type="submit" variant="secondary" size="sm">
                      {t('solo.addRow')}
                    </Button>
                  </form>
                </Card>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'calendar' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card padding="md" className="lg:col-span-5">
            <CardHeader title={t('solo.newEventTitle')} />
            <form
              onSubmit={(e) => void handleAddEvent(e)}
              className="mt-4 space-y-3"
            >
              <Input
                placeholder={t('solo.eventTitlePlaceholder')}
                value={eventTitle}
                onChange={(e) => setEventTitle(e.target.value)}
              />
              <Input
                placeholder={t('solo.eventDatePlaceholder')}
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
              />
              <Input
                placeholder={t('solo.eventTimePlaceholder')}
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                leftIcon={<Calendar className="h-4 w-4" />}
              >
                {t('solo.addEvent')}
              </Button>
            </form>
          </Card>

          <Card padding="md" className="lg:col-span-7">
            <CardHeader
              title={t('solo.tabCalendar')}
              action={
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate('/tools/calendar')}
                >
                  Google Calendar &amp; .ics
                </Button>
              }
            />
            <div className="mt-4">
              {personalData.events.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-5 w-5" />}
                  title="Aucun événement planifié"
                  description="Ajoutez vos rendez-vous et échéances personnelles à gauche."
                />
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {personalData.events.map((evt) => (
                    <li
                      key={evt.id}
                      className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-white">
                          {evt.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {evt.dateLabel} · {evt.timeRange}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                        {evt.locationOrMode}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
