import {
  AlertTriangle,
  FileText,
  Film,
  Loader2,
  NotebookPen,
  Sparkles,
  Trash2,
  UploadCloud,
  Youtube,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { StudyMaterial } from '../../shared/types.ts';
import {
  addPastedNotes,
  addYouTubeLink,
  fetchSampleMaterials,
  uploadStudyFiles,
} from '../api/client.ts';

interface MaterialUploaderProps {
  materials: StudyMaterial[];
  onAddMaterials: (items: StudyMaterial[]) => void;
  onRemoveMaterial: (id: string) => void;
}

export function MaterialUploader({
  materials,
  onAddMaterials,
  onRemoveMaterial,
}: MaterialUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'files' | 'youtube' | 'notes'>('files');
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // YouTube state
  const [ytUrl, setYtUrl] = useState('');
  const [ytNotes, setYtNotes] = useState('');

  // Pasted notes state
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setError(null);
    setLoading(true);
    try {
      const added = await uploadStudyFiles(Array.from(fileList));
      onAddMaterials(added);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddYouTube = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ytUrl.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const mat = await addYouTubeLink(ytUrl.trim(), ytNotes.trim() || undefined);
      onAddMaterials([mat]);
      setYtUrl('');
      setYtNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add YouTube link.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddNotes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const mat = await addPastedNotes(noteTitle.trim(), noteText.trim());
      onAddMaterials([mat]);
      setNoteTitle('');
      setNoteText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add notes.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoadSample = async () => {
    setError(null);
    setLoading(true);
    try {
      const samples = await fetchSampleMaterials();
      onAddMaterials(samples);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load sample pack.');
    } finally {
      setLoading(false);
    }
  };

  const getTypeIcon = (type: StudyMaterial['type']) => {
    if (type === 'youtube') return <Youtube size={16} />;
    if (type === 'text') return <NotebookPen size={16} />;
    return <FileText size={16} />;
  };

  return (
    <section className="glass-card uploader-card">
      <div className="card-header-row">
        <div>
          <span className="step-eyebrow">Step 1 · Study Sources</span>
          <h2>Add Your Materials</h2>
          <p className="muted-sm">
            Upload PDFs or documents, paste YouTube video links, or drop in lecture notes.
          </p>
        </div>

        <button
          type="button"
          className="btn-ghost-accent"
          onClick={handleLoadSample}
          disabled={loading}
        >
          <Sparkles size={15} />
          Try Sample Pack
        </button>
      </div>

      <div className="source-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'files'}
          className={`source-tab ${activeTab === 'files' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('files');
            setError(null);
          }}
        >
          <UploadCloud size={15} />
          PDF &amp; Docs
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'youtube'}
          className={`source-tab ${activeTab === 'youtube' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('youtube');
            setError(null);
          }}
        >
          <Film size={15} />
          YouTube Video
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'notes'}
          className={`source-tab ${activeTab === 'notes' ? 'active' : ''}`}
          onClick={() => {
            setActiveTab('notes');
            setError(null);
          }}
        >
          <NotebookPen size={15} />
          Paste Notes
        </button>
      </div>

      {activeTab === 'files' && (
        <div
          className={`dropzone ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md,.markdown"
            className="sr-only"
            onChange={(e) => void handleFiles(e.target.files)}
          />
          <div className="dropzone-icon">
            {loading ? <Loader2 size={24} className="spin" /> : <UploadCloud size={24} />}
          </div>
          <p className="dropzone-title">
            {loading ? 'Reading your files...' : 'Drop PDFs, Word docs, or text files here'}
          </p>
          <p className="dropzone-sub">or click to browse · supports .pdf, .docx, .txt, .md</p>
        </div>
      )}

      {activeTab === 'youtube' && (
        <form className="input-panel" onSubmit={handleAddYouTube}>
          <label className="field-label" htmlFor="yt-url-input">
            YouTube Video URL
          </label>
          <div className="inline-input-row">
            <input
              id="yt-url-input"
              type="url"
              className="text-input"
              placeholder="https://www.youtube.com/watch?v=..."
              value={ytUrl}
              onChange={(e) => setYtUrl(e.target.value)}
              required
            />
            <button type="submit" className="btn-secondary" disabled={loading || !ytUrl.trim()}>
              {loading ? <Loader2 size={15} className="spin" /> : 'Add Video'}
            </button>
          </div>
          <label className="field-label" htmlFor="yt-notes-input">
            Optional key topics or notes (helpful if video has no captions)
          </label>
          <textarea
            id="yt-notes-input"
            className="textarea-input"
            rows={2}
            placeholder="e.g. Covers memory hierarchies, cache hits/misses, and pipelining..."
            value={ytNotes}
            onChange={(e) => setYtNotes(e.target.value)}
          />
        </form>
      )}

      {activeTab === 'notes' && (
        <form className="input-panel" onSubmit={handleAddNotes}>
          <label className="field-label" htmlFor="notes-title-input">
            Topic or Source Title
          </label>
          <input
            id="notes-title-input"
            type="text"
            className="text-input"
            placeholder="e.g. Biology Chapter 4 Lecture Notes"
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
          />
          <label className="field-label" htmlFor="notes-body-input">
            Study Content
          </label>
          <textarea
            id="notes-body-input"
            className="textarea-input"
            rows={4}
            placeholder="Paste syllabus outlines, textbook excerpts, or class notes here..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            required
          />
          <div className="panel-actions-right">
            <button type="submit" className="btn-secondary" disabled={loading || !noteText.trim()}>
              {loading ? <Loader2 size={15} className="spin" /> : 'Add Notes'}
            </button>
          </div>
        </form>
      )}

      {error && <div className="inline-error">{error}</div>}

      <div className="materials-list-wrap">
        <div className="list-header">
          <span>Added Materials ({materials.length})</span>
          {materials.length > 0 && (
            <span className="muted-xs">
              {materials.reduce((sum, m) => sum + m.sections.length, 0)} study blocks detected
            </span>
          )}
        </div>

        {materials.length === 0 ? (
          <div className="empty-materials">
            No sources added yet. Upload a PDF/doc, paste a YouTube link, or click{' '}
            <strong>Try Sample Pack</strong> above.
          </div>
        ) : (
          <ul className="materials-list">
            {materials.map((mat) => (
              <li key={mat.id} className="material-item">
                <div className={`mat-badge mat-${mat.type}`}>{getTypeIcon(mat.type)}</div>
                <div className="mat-info">
                  <div className="mat-title-row">
                    <strong title={mat.title}>{mat.title}</strong>
                    <span className="mat-meta">
                      {mat.sections.length} section{mat.sections.length === 1 ? '' : 's'} ·{' '}
                      {mat.wordCount.toLocaleString()} words
                    </span>
                  </div>
                  {mat.statusNote && (
                    <div className="mat-warning">
                      <AlertTriangle size={13} />
                      <span>{mat.statusNote}</span>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Remove ${mat.title}`}
                  onClick={() => onRemoveMaterial(mat.id)}
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
