import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  History,
  Lock,
  Presentation,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import { ApiClientError } from '../../services/api/apiClient';
import { getOfficeEditorCapabilities } from '../../services/api/driveContracts';
import {
  driveService,
  validateDriveFileSelection,
} from '../../services/api/driveService';
import { getLocalFileBlob } from '../../services/local/indexedDbStore';
import type { DriveFolder, WorkspaceDocument } from '../../types/drive';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/formatters';

type DriveViewTab = 'files' | 'office';

export function DrivePage() {
  const { t } = useTranslation();
  const {
    session,
    scopedData,
    isSoloMode,
    isPreviewMode,
    createPersonalFolder,
    savePersonalDriveFile,
    deletePersonalDriveFile,
    refreshWorkspaceData,
  } = useAuth();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<DriveViewTab>('files');
  const [query, setQuery] = useState('');
  const [currentFolderId, setCurrentFolderId] = useState<string>('root');
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState<string | null>(null);
  const [uploadErrorMsg, setUploadErrorMsg] = useState<string | null>(null);

  const [folderModalOpen, setFolderModalOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [previewDoc, setPreviewDoc] = useState<WorkspaceDocument | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [previewTextContent, setPreviewTextContent] = useState<string | null>(null);

  const officeCapabilities = getOfficeEditorCapabilities();

  const folderBreadcrumb = useMemo<DriveFolder[]>(() => {
    if (currentFolderId === 'root') return [];
    const map = new Map(scopedData.folders.map((f) => [f.id, f]));
    const chain: DriveFolder[] = [];
    let cursor: string | null = currentFolderId;
    let safety = 0;
    while (cursor && cursor !== 'root' && safety < 20) {
      const node = map.get(cursor);
      if (!node) break;
      chain.unshift(node);
      cursor = node.parentId;
      safety += 1;
    }
    return chain;
  }, [currentFolderId, scopedData.folders]);

  const currentFolderPath = useMemo(() => {
    if (folderBreadcrumb.length === 0) return '/';
    return `/${folderBreadcrumb.map((f) => f.name).join('/')}`;
  }, [folderBreadcrumb]);

  const visibleFolders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedData.folders.filter((f) => {
      if (q) return f.name.toLowerCase().includes(q);
      return currentFolderId === 'root'
        ? f.parentId === null || f.parentId === 'root'
        : f.parentId === currentFolderId;
    });
  }, [scopedData.folders, currentFolderId, query]);

  const visibleDocuments = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedData.documents.filter((doc) => {
      if (q) {
        return (
          doc.name.toLowerCase().includes(q) ||
          doc.folderPath.toLowerCase().includes(q)
        );
      }
      return (doc.folderId || 'root') === currentFolderId;
    });
  }, [scopedData.documents, currentFolderId, query]);

  useEffect(() => {
    if (!previewDoc) {
      setPreviewObjectUrl(null);
      setPreviewTextContent(null);
      return;
    }

    let createdUrl: string | null = null;
    let cancelled = false;

    const loadPreview = async () => {
      if (previewDoc.localBlobKey) {
        const record = await getLocalFileBlob(previewDoc.localBlobKey);
        if (cancelled || !record) return;
        const mime = record.mimeType.toLowerCase();
        if (
          mime.startsWith('text/') ||
          previewDoc.extension === 'md' ||
          previewDoc.extension === 'json' ||
          previewDoc.extension === 'csv'
        ) {
          const text = await record.blob.text();
          if (!cancelled) setPreviewTextContent(text.slice(0, 12000));
        } else if (mime.startsWith('image/') || mime === 'application/pdf') {
          createdUrl = URL.createObjectURL(record.blob);
          if (!cancelled) setPreviewObjectUrl(createdUrl);
        }
      }
    };

    void loadPreview();
    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [previewDoc]);

  const processFilesUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setUploadSuccessMsg(null);
    setUploadErrorMsg(null);

    if (isPreviewMode || !session.member) {
      setUploadErrorMsg(
        'En mode prévisualisation, aucun fichier ne peut être enregistré. Connectez-vous en Mode Solo ou Organisation pour importer des documents.'
      );
      return;
    }

    setIsUploading(true);
    let savedCount = 0;

    try {
      for (const file of files) {
        const validation = validateDriveFileSelection(file);
        if (!validation.valid) {
          setUploadErrorMsg(
            `${file.name} : ${validation.error ?? 'Fichier invalide.'}`
          );
          continue;
        }

        if (isSoloMode) {
          await savePersonalDriveFile(file, currentFolderId, currentFolderPath);
          savedCount += 1;
        } else if (session.organizationId) {
          const intent = await driveService.requestUploadIntent(
            session.organizationId,
            {
              fileName: file.name,
              mimeType: file.type || 'application/octet-stream',
              sizeBytes: file.size,
              folderId: currentFolderId === 'root' ? undefined : currentFolderId,
              accessScope: 'team',
            }
          );
          await driveService.uploadBinaryToSignedUrl(
            intent.uploadUrl,
            file,
            intent.method ?? 'PUT'
          );
          await driveService.confirmUpload(
            session.organizationId,
            intent.documentId
          );
          savedCount += 1;
        } else {
          setUploadErrorMsg(
            'Aucune organisation configurée pour le stockage serveur. Basculez en Mode Solo ou liez votre organisation.'
          );
          break;
        }
      }

      if (savedCount > 0) {
        if (!isSoloMode) {
          await refreshWorkspaceData();
        }
        setUploadSuccessMsg(
          isSoloMode
            ? `${savedCount} fichier(s) enregistré(s) dans votre espace Mode Solo (IndexedDB).`
            : `${savedCount} fichier(s) téléversé(s) et confirmé(s) sur le serveur.`
        );
      }
    } catch (err) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Erreur lors du téléversement.';
      setUploadErrorMsg(
        `${t('drive.uploadErrorTitle')} : ${msg} Aucun fichier fictif n’a été enregistré.`
      );
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    setUploadErrorMsg(null);
    setUploadSuccessMsg(null);

    if (isPreviewMode || !session.member) {
      setUploadErrorMsg(
        'Connectez-vous pour créer des dossiers persistants dans SMART DRIVE.'
      );
      setFolderModalOpen(false);
      return;
    }

    try {
      if (isSoloMode) {
        await createPersonalFolder(
          clean,
          currentFolderId === 'root' ? null : currentFolderId
        );
        setUploadSuccessMsg(`Dossier « ${clean} » créé dans votre espace Solo.`);
      } else if (session.organizationId) {
        await driveService.createFolder(session.organizationId, {
          name: clean,
          parentId: currentFolderId === 'root' ? null : currentFolderId,
        });
        await refreshWorkspaceData();
        setUploadSuccessMsg(`Dossier « ${clean} » créé.`);
      }
      setNewFolderName('');
      setFolderModalOpen(false);
    } catch (err) {
      setUploadErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'La création de dossiers serveur requiert les endpoints SMART DRIVE FastAPI.'
      );
      setFolderModalOpen(false);
    }
  };

  const handleDownloadDocument = async (doc: WorkspaceDocument) => {
    setUploadErrorMsg(null);
    if (doc.localBlobKey) {
      const record = await getLocalFileBlob(doc.localBlobKey);
      if (!record) {
        setUploadErrorMsg(
          'Le contenu binaire local de ce fichier n’est plus présent dans IndexedDB.'
        );
        return;
      }
      const url = URL.createObjectURL(record.blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    if (!isSoloMode && session.organizationId) {
      try {
        const res = await driveService.getDownloadUrl(
          session.organizationId,
          doc.id
        );
        const a = document.createElement('a');
        a.href = res.downloadUrl;
        a.download = res.fileName || doc.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      } catch (err) {
        setUploadErrorMsg(
          err instanceof ApiClientError
            ? err.message
            : 'Téléchargement serveur indisponible.'
        );
      }
    }
  };

  const handleDeleteDocument = async (doc: WorkspaceDocument) => {
    setUploadErrorMsg(null);
    try {
      if (isSoloMode) {
        await deletePersonalDriveFile(doc.id);
        setUploadSuccessMsg(`Document « ${doc.name} » supprimé.`);
      } else if (session.organizationId) {
        await driveService.deleteDocument(session.organizationId, doc.id);
        await refreshWorkspaceData();
        setUploadSuccessMsg(`Document « ${doc.name} » supprimé.`);
      }
    } catch (err) {
      setUploadErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : 'Suppression impossible sur le serveur.'
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('drive.title')}
        subtitle={t('drive.subtitle')}
        helpText="Importez des fichiers par sélection ou glisser-déposer, classez-les par dossiers et consultez l’architecture ONLYOFFICE / Collabora."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setFolderModalOpen(true)}
              leftIcon={<FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t('drive.newFolderButton')}
            </Button>
            <Button
              size="sm"
              isLoading={isUploading}
              onClick={() => fileInputRef.current?.click()}
              leftIcon={<Upload className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t('drive.uploadButton')}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void processFilesUpload(e.target.files);
                }
              }}
            />
          </div>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder={t('drive.searchPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('files')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
              activeTab === 'files'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            {t('drive.tabFiles')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('office')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
              activeTab === 'office'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            {t('drive.tabOffice')}
          </button>
        </div>
      </div>

      {uploadSuccessMsg && (
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadSuccessMsg}</span>
        </div>
      )}

      {uploadErrorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{uploadErrorMsg}</span>
        </div>
      )}

      {activeTab === 'files' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-8">
            {/* Zone de dépôt glisser-déposer réelle */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) {
                  void processFilesUpload(e.dataTransfer.files);
                }
              }}
              className={cn(
                'flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer',
                isDragging
                  ? 'border-blue-600 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                  : 'border-slate-300 bg-white hover:border-blue-500 dark:border-slate-700 dark:bg-slate-900'
              )}
            >
              <Upload
                className="h-6 w-6 text-blue-700 dark:text-blue-400"
                aria-hidden="true"
              />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-white">
                {t('drive.dropzoneTitle')}
              </p>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                {t('drive.dropzoneHint')}
              </p>
            </div>

            <Card padding="md">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setCurrentFolderId('root')}
                    className={cn(
                      'font-medium hover:underline cursor-pointer',
                      currentFolderId === 'root'
                        ? 'text-blue-700 dark:text-blue-400'
                        : 'text-slate-500 dark:text-slate-400'
                    )}
                  >
                    {t('drive.folderRoot')}
                  </button>
                  {folderBreadcrumb.map((folder) => (
                    <span key={folder.id} className="flex items-center gap-1.5">
                      <span className="text-slate-400">/</span>
                      <button
                        type="button"
                        onClick={() => setCurrentFolderId(folder.id)}
                        className={cn(
                          'font-medium hover:underline cursor-pointer',
                          currentFolderId === folder.id
                            ? 'text-blue-700 dark:text-blue-400'
                            : 'text-slate-500 dark:text-slate-400'
                        )}
                      >
                        {folder.name}
                      </button>
                    </span>
                  ))}
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isSoloMode
                    ? 'Stockage privé Mode Solo (IndexedDB)'
                    : 'Espace Organisation'}
                </span>
              </div>

              {/* Dossiers enfants */}
              {visibleFolders.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {visibleFolders.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      onClick={() => setCurrentFolderId(folder.id)}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-200 p-3 text-left text-xs font-medium text-slate-800 hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800/60 cursor-pointer"
                    >
                      <Folder
                        className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
                        aria-hidden="true"
                      />
                      <span className="truncate">{folder.name}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Documents */}
              <div className="mt-4">
                {visibleDocuments.length === 0 && visibleFolders.length === 0 ? (
                  <EmptyState
                    icon={<FolderOpen className="h-5 w-5" />}
                    title={t('drive.emptyTitle')}
                    description={
                      isSoloMode
                        ? t('drive.emptyDescSolo')
                        : t('drive.emptyDescOrg')
                    }
                    actionLabel={t('drive.uploadButton')}
                    onAction={() => fileInputRef.current?.click()}
                  />
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                    {visibleDocuments.map((doc) => (
                      <li
                        key={doc.id}
                        className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {doc.name}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {doc.folderPath} · {formatBytes(doc.sizeBytes)} · v
                            {doc.currentVersion} · {doc.ownerName}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {doc.localBlobKey && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setPreviewDoc(doc)}
                              leftIcon={
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              }
                            >
                              {t('common.preview')}
                            </Button>
                          )}
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => void handleDownloadDocument(doc)}
                            leftIcon={
                              <Download
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            }
                          >
                            {t('common.download')}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-label={t('common.delete')}
                            onClick={() => void handleDeleteDocument(doc)}
                          >
                            <Trash2
                              className="h-3.5 w-3.5 text-red-600 dark:text-red-400"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
          </div>

          <Card padding="md" className="lg:col-span-4 space-y-5">
            <div>
              <CardHeader
                title="Propriétés et gouvernance"
                subtitle="Stockage & traçabilité réels"
              />
              <ul className="mt-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <li className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                  <span>
                    <strong>Cloisonnement strict :</strong>{' '}
                    {isSoloMode
                      ? 'Fichiers stockés dans IndexedDB sous la clé isolée de votre compte Mode Solo.'
                      : 'Les téléversements organisationnels passent par URL signée serveur + confirmation.'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <History className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400" />
                  <span>
                    <strong>Validation MIME & taille :</strong> contrôle des
                    extensions autorisées et limite de 25 Mo avant enregistrement.
                  </span>
                </li>
              </ul>
            </div>
          </Card>
        </div>
      ) : (
        <div className="space-y-4">
          <Card padding="md">
            <CardHeader
              title="Architecture d’édition bureautique en ligne (ONLYOFFICE & Collabora)"
              subtitle="Intégration préparée sans installation de serveur bureautique dans ce dépôt"
            />
            <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              SMARTOFFICE est structuré pour ouvrir, co-éditer et sauvegarder
              vos documents via un serveur indépendant{' '}
              <strong>ONLYOFFICE DocumentServer</strong> ou{' '}
              <strong>Collabora Online</strong>. Conformément au cadrage
              technique, aucun serveur bureautique n’est installé dans le
              frontend.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <FileText className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Documents texte
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Co-édition, commentaires, suivi des révisions (.docx, .odt).
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <FileSpreadsheet className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Tableurs
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Feuilles de calcul, formules et exports (.xlsx, .ods).
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                <Presentation className="h-5 w-5 text-blue-700 dark:text-blue-400" />
                <p className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-white">
                  Présentations
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Supports d’équipe (.pptx, .odp).
                </p>
              </div>
            </div>

            <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
              {officeCapabilities.map((cap) => (
                <div
                  key={cap.provider}
                  className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {cap.label}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Protocole : {cap.protocol} · Signature JWT & Callback URL
                      gérés par FastAPI (voir docs/ONLYOFFICE_ARCHITECTURE.md)
                    </p>
                    {cap.pendingReason && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {cap.pendingReason}
                      </p>
                    )}
                  </div>
                  <StatusIndicator
                    tone={
                      cap.configured
                        ? 'success'
                        : cap.choiceRetained
                          ? 'warning'
                          : 'neutral'
                    }
                    label={
                      cap.configured
                        ? 'Service configuré'
                        : cap.choiceRetained
                          ? 'Choix retenu · En attente'
                          : 'Secondaire · Non activé'
                    }
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Modal création de dossier */}
      <Modal
        open={folderModalOpen}
        onClose={() => setFolderModalOpen(false)}
        title={t('drive.newFolderButton')}
        subtitle={`Emplacement : ${currentFolderPath}`}
      >
        <form onSubmit={(e) => void handleCreateFolder(e)} className="space-y-4">
          <Input
            label={t('drive.folderNamePlaceholder')}
            placeholder="Ex. Contrats 2026"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setFolderModalOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm">
              {t('drive.createFolder')}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal aperçu local */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name ?? ''}
        subtitle={
          previewDoc ? `${previewDoc.folderPath} · ${formatBytes(previewDoc.sizeBytes)}` : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {previewDoc && (
          <div className="space-y-4">
            {previewTextContent !== null ? (
              <pre className="max-h-96 overflow-auto rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200">
                {previewTextContent}
              </pre>
            ) : previewObjectUrl && previewDoc.mimeType.startsWith('image/') ? (
              <img
                src={previewObjectUrl}
                alt={previewDoc.name}
                className="max-h-96 w-full rounded-lg border border-slate-200 object-contain dark:border-slate-800"
              />
            ) : previewObjectUrl && previewDoc.mimeType === 'application/pdf' ? (
              <iframe
                src={previewObjectUrl}
                title={previewDoc.name}
                className="h-96 w-full rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Aperçu direct non disponible pour ce format (.{previewDoc.extension}). Utilisez le bouton Télécharger pour l’ouvrir localement.
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button
                size="sm"
                onClick={() => void handleDownloadDocument(previewDoc)}
                leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {t('common.download')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setPreviewDoc(null)}
              >
                {t('common.close')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
