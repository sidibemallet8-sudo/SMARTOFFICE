import {
  CheckCircle2,
  CheckSquare,
  Circle,
  FolderKanban,
  Plus,
} from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import type { TaskPriority } from '../../types/workspace';
import { cn } from '../../utils/cn';

type WorkTab = 'projects' | 'tasks';

export function WorkPage() {
  const {
    session,
    scopedData,
    isSoloMode,
    createPersonalProject,
    createPersonalTask,
    togglePersonalTaskStatus,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<WorkTab>('projects');
  const [createProjectOpen, setCreateProjectOpen] = useState(false);
  const [createTaskOpen, setCreateTaskOpen] = useState(false);

  const [projectName, setProjectName] = useState('');
  const [projectDueDate, setProjectDueDate] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskPriority, setTaskPriority] = useState<TaskPriority>('medium');
  const [taskProjectName, setTaskProjectName] = useState('');
  const [createNotice, setCreateNotice] = useState<string | null>(null);

  const canSeeAllProjects = session.permissions.canViewAllProjects;

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectName.trim()) {
      setCreateNotice('Veuillez saisir un intitulé pour le projet.');
      return;
    }
    if (isSoloMode) {
      await createPersonalProject(projectName, projectDueDate);
      setProjectName('');
      setProjectDueDate('');
      setCreateProjectOpen(false);
      setCreateNotice(null);
      return;
    }
    setCreateNotice(
      'La création de projets d’organisation nécessite l’API SMART WORK côté serveur (non incluse dans les 6 routes backend actuelles).'
    );
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setCreateNotice('Veuillez saisir un intitulé pour la tâche.');
      return;
    }
    if (isSoloMode) {
      await createPersonalTask(
        taskTitle,
        taskDueDate,
        taskPriority,
        taskProjectName
      );
      setTaskTitle('');
      setTaskDueDate('');
      setTaskProjectName('');
      setCreateTaskOpen(false);
      setCreateNotice(null);
      return;
    }
    setCreateNotice(
      'La création de tâches d’organisation nécessite l’API SMART WORK côté serveur.'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART WORK"
        subtitle={
          isSoloMode
            ? 'Vos projets personnels, échéances et tâches quotidiennes enregistrés en Mode Solo.'
            : canSeeAllProjects
              ? 'Supervision de l’ensemble des projets, missions et tâches de l’organisation.'
              : 'Suivi de vos projets autorisés, missions et tâches assignées.'
        }
        helpText="Centralisez vos projets et suivez l’avancement de vos tâches."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setCreateNotice(null);
                setCreateTaskOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Nouvelle tâche
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setCreateNotice(null);
                setCreateProjectOpen(true);
              }}
              leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Nouveau projet
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab('projects')}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
            activeTab === 'projects'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          )}
        >
          Projets ({scopedData.projects.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={cn(
            'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
            activeTab === 'tasks'
              ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
              : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
          )}
        >
          Tâches ({scopedData.tasks.length})
        </button>
      </div>

      {activeTab === 'projects' ? (
        <Card padding="md">
          <CardHeader
            title={
              isSoloMode
                ? 'Mes projets Mode Solo'
                : canSeeAllProjects
                  ? 'Projets de l’organisation'
                  : 'Projets autorisés'
            }
            subtitle="Vue adaptée sur ordinateur, tablette et téléphone"
          />
          <div className="mt-4">
            {scopedData.projects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="h-5 w-5" />}
                title="Aucun projet pour le moment"
                description="Créez votre premier projet pour commencer à organiser les tâches et échéances."
                actionLabel="Créer un projet"
                onAction={() => {
                  setCreateNotice(null);
                  setCreateProjectOpen(true);
                }}
              />
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {scopedData.projects.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-lg border border-slate-200 p-4 dark:border-slate-800"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-slate-400">{p.code}</p>
                        <p className="font-medium text-slate-900 dark:text-white">
                          {p.name}
                        </p>
                      </div>
                      <StatusIndicator tone="info" label={p.status} />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      {p.leadName} · Échéance {p.dueDate}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      ) : (
        <Card padding="md">
          <CardHeader
            title="Suivi des tâches"
            subtitle="Cochez une tâche en Mode Solo pour la marquer terminée"
          />
          <div className="mt-4">
            {scopedData.tasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="Aucune tâche pour le moment"
                description="Ajoutez vos tâches pour suivre vos priorités et échéances."
                actionLabel="Nouvelle tâche"
                onAction={() => {
                  setCreateNotice(null);
                  setCreateTaskOpen(true);
                }}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedData.tasks.map((t) => {
                  const isDone = t.status === 'done';
                  return (
                    <li
                      key={t.id}
                      className="flex items-center justify-between gap-3 py-3 text-sm"
                    >
                      <button
                        type="button"
                        disabled={!isSoloMode}
                        onClick={() => void togglePersonalTaskStatus(t.id)}
                        className={cn(
                          'flex items-start gap-2.5 text-left',
                          isSoloMode && 'cursor-pointer'
                        )}
                      >
                        {isDone ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div>
                          <p
                            className={cn(
                              'font-medium text-slate-900 dark:text-slate-100',
                              isDone && 'line-through text-slate-400'
                            )}
                          >
                            {t.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {t.projectName ? `${t.projectName} · ` : ''}
                            {t.assigneeName} · Échéance {t.dueDate}
                          </p>
                        </div>
                      </button>

                      <StatusIndicator
                        tone={t.priority === 'high' ? 'warning' : 'neutral'}
                        label={t.priority}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </Card>
      )}

      {/* Modal Nouveau Projet */}
      <Modal
        open={createProjectOpen}
        onClose={() => setCreateProjectOpen(false)}
        title="Nouveau projet"
        subtitle={
          isSoloMode
            ? 'Enregistré dans votre espace Mode Solo (IndexedDB)'
            : 'Rattachement à votre organisation active'
        }
      >
        <form onSubmit={(e) => void handleCreateProject(e)} className="space-y-4">
          <Input
            label="Intitulé du projet"
            placeholder="Nom du projet"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
          />
          <Input
            label="Échéance"
            placeholder="Ex. 20 déc. 2026"
            value={projectDueDate}
            onChange={(e) => setProjectDueDate(e.target.value)}
          />
          {createNotice && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {createNotice}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateProjectOpen(false)}
            >
              Fermer
            </Button>
            <Button type="submit" size="sm">
              {isSoloMode ? 'Créer le projet' : 'Préparer la création'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal Nouvelle Tâche */}
      <Modal
        open={createTaskOpen}
        onClose={() => setCreateTaskOpen(false)}
        title="Nouvelle tâche"
        subtitle={
          isSoloMode
            ? 'Ajoutée à votre liste personnelle Mode Solo'
            : 'Rattachement à votre organisation'
        }
      >
        <form onSubmit={(e) => void handleCreateTask(e)} className="space-y-4">
          <Input
            label="Intitulé de la tâche"
            placeholder="Ex. Préparer la présentation client"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Échéance"
              placeholder="Aujourd’hui / 15 déc."
              value={taskDueDate}
              onChange={(e) => setTaskDueDate(e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Priorité
              </label>
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as TaskPriority)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
              </select>
            </div>
          </div>
          <Input
            label="Projet associé (facultatif)"
            placeholder="Nom du projet"
            value={taskProjectName}
            onChange={(e) => setTaskProjectName(e.target.value)}
          />
          {createNotice && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {createNotice}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setCreateTaskOpen(false)}
            >
              Fermer
            </Button>
            <Button type="submit" size="sm">
              Ajouter la tâche
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
