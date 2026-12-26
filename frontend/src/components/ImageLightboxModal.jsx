import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);
const getDistance = (t1, t2) =>
  Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

export default function ImageLightboxModal({
  images = [],
  initialIndex = 0,
  title = "Product Image",
  isOpen,
  onClose,
}) {
  const safeImages = Array.isArray(images) && images.length > 0 ? images : [];
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const lastTapRef = useRef(0);
  const gestureRef = useRef({
    mode: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    startDist: 0,
    startScale: 1,
  });

  const resetTransform = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setActiveIndex(
      Math.min(Math.max(initialIndex, 0), Math.max(safeImages.length - 1, 0))
    );
    resetTransform();
  }, [isOpen, initialIndex, safeImages.length, resetTransform]);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
      if (e.key === "ArrowRight" && safeImages.length > 1) {
        setActiveIndex((i) => (i + 1) % safeImages.length);
        resetTransform();
      }
      if (e.key === "ArrowLeft" && safeImages.length > 1) {
        setActiveIndex((i) => (i - 1 + safeImages.length) % safeImages.length);
        resetTransform();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose, safeImages.length, resetTransform]);

  if (!isOpen || safeImages.length === 0) return null;

  const currentSrc = safeImages[activeIndex];

  const selectIndex = (idx) => {
    const nextIdx = (idx + safeImages.length) % safeImages.length;
    setActiveIndex(nextIdx);
    resetTransform();
  };

  const handleZoomStep = (delta) => {
    setScale((prev) => {
      const next = clamp(Number((prev + delta).toFixed(2)), 1, 3.5);
      if (next === 1) setOffset({ x: 0, y: 0 });
      return next;
    });
  };

  const handleDoubleTapOrClick = (e) => {
    const now = Date.now();
    const isDouble = now - lastTapRef.current < 280;
    lastTapRef.current = now;

    if (e.type === "dblclick" || isDouble) {
      if (scale > 1) {
        resetTransform();
      } else {
        setScale(2.2);
      }
    }
  };

  const handleTouchStart = (e) => {
    if (e.touches.length === 2) {
      const dist = getDistance(e.touches[0], e.touches[1]);
      gestureRef.current = {
        mode: "pinch",
        startDist: dist,
        startScale: scale,
        startX: 0,
        startY: 0,
        originX: offset.x,
        originY: offset.y,
      };
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      gestureRef.current = {
        mode: scale > 1 ? "pan" : "swipe",
        startX: t.clientX,
        startY: t.clientY,
        originX: offset.x,
        originY: offset.y,
        startDist: 0,
        startScale: scale,
      };
    }
  };

  const handleTouchMove = (e) => {
    const g = gestureRef.current;

    if (e.touches.length === 2 && g.mode === "pinch") {
      e.preventDefault();
      const dist = getDistance(e.touches[0], e.touches[1]);
      if (g.startDist > 0) {
        const nextScale = clamp(
          Number(((dist / g.startDist) * g.startScale).toFixed(2)),
          1,
          3.5
        );
        setScale(nextScale);
        if (nextScale === 1) setOffset({ x: 0, y: 0 });
      }
      return;
    }

    if (e.touches.length === 1 && g.mode === "pan" && scale > 1) {
      e.preventDefault();
      const t = e.touches[0];
      const maxPan = (scale - 1) * 140;
      setOffset({
        x: clamp(g.originX + (t.clientX - g.startX), -maxPan, maxPan),
        y: clamp(g.originY + (t.clientY - g.startY), -maxPan, maxPan),
      });
    }
  };

  const handleTouchEnd = (e) => {
    const g = gestureRef.current;
    if (g.mode === "swipe" && scale === 1 && e.changedTouches.length === 1) {
      const dx = e.changedTouches[0].clientX - g.startX;
      if (Math.abs(dx) > 55 && safeImages.length > 1) {
        selectIndex(activeIndex + (dx < 0 ? 1 : -1));
      }
    }
    gestureRef.current.mode = null;
  };

  return (
    <div
      className="fixed inset-0 z-[999] flex flex-col bg-black/95 text-white select-none"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-black/60 backdrop-blur-xs">
        <div className="min-w-0">
          <p className="text-xs font-bold text-orange-400">
            {scale.toFixed(1)}x Zoom
            {safeImages.length > 1
              ? ` • ${activeIndex + 1} / ${safeImages.length}`
              : ""}
          </p>
          <p className="text-xs text-gray-300 truncate max-w-[200px] sm:max-w-md">
            {title}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleZoomStep(-0.5)}
            aria-label="Zoom out"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoomStep(0.5)}
            aria-label="Zoom in"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={resetTransform}
            aria-label="Reset zoom"
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close lightbox"
            className="ml-1 p-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden p-4 touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleDoubleTapOrClick}
        onDoubleClick={handleDoubleTapOrClick}
      >
        {safeImages.length > 1 && scale === 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectIndex(activeIndex - 1);
              }}
              aria-label="Previous image"
              className="hidden sm:flex absolute left-4 z-10 p-2.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                selectIndex(activeIndex + 1);
              }}
              aria-label="Next image"
              className="hidden sm:flex absolute right-4 z-10 p-2.5 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <img
          src={currentSrc}
          alt={`${title} - view ${activeIndex + 1}`}
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transition: gestureRef.current.mode
              ? "none"
              : "transform 180ms ease-out",
          }}
          className="max-h-full max-w-full object-contain rounded-lg"
        />

        <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-1 text-[11px] text-gray-200 whitespace-nowrap">
          Pinch or double-tap to zoom • Swipe to switch
        </div>
      </div>

      {safeImages.length > 1 && (
        <div className="flex items-center justify-center gap-2 px-4 py-3 border-t border-white/10 bg-black/70 overflow-x-auto">
          {safeImages.map((img, idx) => (
            <button
              key={`${img}-${idx}`}
              type="button"
              onClick={() => selectIndex(idx)}
              className={`h-12 w-12 shrink-0 rounded-md overflow-hidden border-2 transition cursor-pointer ${
                idx === activeIndex
                  ? "border-orange-500 scale-105"
                  : "border-white/20 opacity-65 hover:opacity-100"
              }`}
            >
              <img
                src={img}
                alt={`Thumbnail ${idx + 1}`}
                className="h-full w-full object-cover bg-white"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}