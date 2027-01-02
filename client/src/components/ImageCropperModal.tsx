import React, { useEffect, useRef, useState } from 'react';
import { Crop, X, Check, SpinnerGap } from '@phosphor-icons/react';
import { api } from '../api';

interface ImageCropperModalProps {
  open: boolean;
  imageSrc: string;
  onClose: () => void;
  onCropped: (assetUrl: string, caption: string) => void;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  open,
  imageSrc,
  onClose,
  onCropped,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setRect(null);
      setCaption('');
      setError('');
    }
  }, [open, imageSrc]);

  if (!open) return null;

  const getRelativePoint = (e: React.MouseEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(bounds.width, e.clientX - bounds.left)),
      y: Math.max(0, Math.min(bounds.height, e.clientY - bounds.top)),
    };
  };

  const onMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const pt = getRelativePoint(e);
    setStartPt(pt);
    setRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    setDragging(true);
  };

  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!dragging || !startPt) return;
    const pt = getRelativePoint(e);
    setRect({
      x: Math.min(startPt.x, pt.x),
      y: Math.min(startPt.y, pt.y),
      w: Math.abs(pt.x - startPt.x),
      h: Math.abs(pt.y - startPt.y),
    });
  };

  const onMouseUp = () => {
    setDragging(false);
  };

  const handleConfirm = async () => {
    const img = imgRef.current;
    if (!img) return;
    setSaving(true);
    setError('');
    try {
      const displayW = img.clientWidth || 1;
      const displayH = img.clientHeight || 1;
      const scaleX = img.naturalWidth / displayW;
      const scaleY = img.naturalHeight / displayH;

      const useRect =
        rect && rect.w > 12 && rect.h > 12
          ? rect
          : { x: 0, y: 0, w: displayW, h: displayH };

      const sx = Math.round(useRect.x * scaleX);
      const sy = Math.round(useRect.y * scaleY);
      const sw = Math.max(10, Math.round(useRect.w * scaleX));
      const sh = Math.max(10, Math.round(useRect.h * scaleY));

      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('无法初始化画布');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = canvas.toDataURL('image/png');
      const uploaded = await api.uploadAssetBase64(dataUrl, 'fig');
      onCropped(uploaded.url, caption.trim() || '原题配图');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '裁剪保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="从原卷照片裁剪配图"
        className="ef-card w-full max-w-4xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2 text-sm">
            <Crop size={16} className="text-[var(--fg-muted)]" aria-hidden="true" />
            <span className="font-editorial font-semibold text-[var(--fg)]">裁剪原题配图</span>
            <span className="text-xs text-[var(--fg-subtle)] hidden sm:inline">
              · 拖动框选目标图形，不框选则保留整张图
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-subtle)] cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-5 overflow-auto flex-1 flex flex-col items-center bg-[var(--surface-subtle)]">
          <div
            className="relative inline-block select-none cursor-crosshair border border-[var(--border-strong)] rounded-lg overflow-hidden bg-black/10"
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
            onMouseUp={onMouseUp}
            onMouseLeave={onMouseUp}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="待裁剪试卷原图"
              draggable={false}
              className="block max-w-full max-h-[55vh] object-contain"
            />
            {rect && rect.w > 4 && rect.h > 4 && (
              <div
                className="absolute border-2 border-[var(--fg)] bg-[var(--fg)]/10 pointer-events-none"
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                }}
              />
            )}
          </div>
          {error && <p className="mt-3 text-xs text-[var(--danger)]">{error}</p>}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/70 flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="图片说明（如：图 1 函数曲线示意图）"
            className="ef-input flex-1 min-w-[200px] px-3 py-1.5 rounded-lg text-xs sm:text-sm"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="ef-btn-ghost px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer"
            >
              取消
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={saving}
              className="ef-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {saving ? (
                <SpinnerGap size={14} className="animate-spin" aria-hidden="true" />
              ) : (
                <Check size={14} weight="bold" aria-hidden="true" />
              )}
              保存并插入题干
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
