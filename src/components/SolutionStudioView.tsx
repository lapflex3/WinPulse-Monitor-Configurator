import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, FileCode2, FolderTree, Package } from 'lucide-react';
import { buildSolutionFiles } from '../core/solutionGenerator';
import { APP_WATERMARK, type SolutionFile } from '../core/types';

interface SolutionStudioViewProps {
  onNotify: (msg: string) => void;
}

export function SolutionStudioView({ onNotify }: SolutionStudioViewProps) {
  const files = useMemo(() => buildSolutionFiles(), []);
  const [selectedPath, setSelectedPath] = useState<string>(files[0].path);
  const [frameworkFilter, setFrameworkFilter] = useState<'All' | SolutionFile['framework']>('All');
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);

  const filteredFiles = useMemo(
    () => (frameworkFilter === 'All' ? files : files.filter((f) => f.framework === frameworkFilter)),
    [files, frameworkFilter]
  );

  const activeFile = files.find((f) => f.path === selectedPath) ?? filteredFiles[0] ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      onNotify(`Copied ${activeFile.name}`);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      onNotify('Clipboard unavailable in this context.');
    }
  };

  const handleDownloadSingle = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onNotify(`Downloaded ${activeFile.name}`);
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const zip = new JSZip();
      for (const file of files) {
        zip.file(file.path, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'WinPulse-Windows11-Solution.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Downloaded complete WinPulse.sln solution archive (${files.length} files).`);
    } catch {
      onNotify('Failed to generate ZIP archive.');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 h-full min-h-0">
      {/* Header Toolbar */}
      <div className="mica-surface rounded-lg border border-[var(--wp-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-md bg-[var(--wp-surface-hover)]" role="group" aria-label="Filter solution files by project">
            {(['All', 'Root', 'Shared', 'WinUI3', 'WPF'] as const).map((fw) => (
              <button
                key={fw}
                type="button"
                onClick={() => setFrameworkFilter(fw)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  frameworkFilter === fw
                    ? 'bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] shadow-sm'
                    : 'text-[var(--wp-ink-muted)] hover:text-[var(--wp-ink)]'
                }`}
              >
                {fw === 'WinUI3' ? 'WinUI 3' : fw}
              </button>
            ))}
          </div>
          <span className="text-xs text-[var(--wp-ink-subtle)]">
            .NET 8 · CommunityToolkit.Mvvm · Watermark=&quot;{APP_WATERMARK}&quot;
          </span>
        </div>

        <button
          type="button"
          disabled={zipping}
          onClick={handleDownloadZip}
          className="h-9 px-4 text-xs font-medium rounded-md bg-[var(--wp-accent)] text-[var(--wp-accent-ink)] hover:bg-[var(--wp-accent-hover)] disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Package className="w-3.5 h-3.5" aria-hidden="true" />
          {zipping ? 'Packaging...' : 'Download Full Solution (.zip)'}
        </button>
      </div>

      {/* Explorer + Code Viewer */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1 min-h-0">
        <aside className="mica-surface rounded-lg border border-[var(--wp-border)] w-full lg:w-72 shrink-0 overflow-auto p-3 flex flex-col gap-1">
          <div className="px-2 py-1.5 text-xs font-semibold text-[var(--wp-ink-subtle)] flex items-center gap-1.5">
            <FolderTree className="w-3.5 h-3.5" aria-hidden="true" />
            Solution Explorer ({filteredFiles.length})
          </div>
          {filteredFiles.map((file) => {
            const active = activeFile.path === file.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                className={`w-full text-left px-2.5 py-2 rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--wp-surface-active)] text-[var(--wp-accent)]'
                    : 'text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)]'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-medium truncate">
                  <FileCode2 className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate">{file.name}</span>
                </div>
                <div className="text-[10px] font-mono text-[var(--wp-ink-subtle)] truncate pl-5 mt-0.5">
                  {file.framework} · {file.folder}
                </div>
              </button>
            );
          })}
        </aside>

        <section className="mica-surface rounded-lg border border-[var(--wp-border)] flex-1 min-w-0 flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[var(--wp-border)] solid-surface flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-[var(--wp-ink)] truncate">
                {activeFile.path}
              </div>
              <div className="text-xs text-[var(--wp-ink-muted)] mt-0.5">
                {activeFile.description}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Copy className="w-3.5 h-3.5" aria-hidden="true" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="h-8 px-3 text-xs font-medium rounded-md border border-[var(--wp-border-strong)] bg-[var(--wp-surface-solid)] text-[var(--wp-ink)] hover:bg-[var(--wp-surface-hover)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>

          <pre className="flex-1 overflow-auto p-4 font-mono text-[11.5px] leading-relaxed text-[var(--wp-ink)] bg-[var(--wp-surface-alt)] whitespace-pre">
            <code>{activeFile.content}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
