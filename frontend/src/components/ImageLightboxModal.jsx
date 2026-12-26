import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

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

  const lastTouchTapRef = useRef(0);
  const gestureRef = useRef({
    mode: null,
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    startDist: 0,
    startScale: 1,
    moved: false,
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

  const toggleDoubleTapZoom = () => {
    if (scale > 1) {
      resetTransform();
    } else {
      setScale(2.2);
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
        moved: true,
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
        moved: false,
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
      const dx = t.clientX - g.startX;
      const dy = t.clientY - g.startY;
      if (Math.hypot(dx, dy) > 8) g.moved = true;
      const maxPan = (scale - 1) * 140;
      setOffset({
        x: clamp(g.originX + dx, -maxPan, maxPan),
        y: clamp(g.originY + dy, -maxPan, maxPan),
      });
      return;
    }

    if (e.touches.length === 1 && g.mode === "swipe") {
      const dx = e.touches[0].clientX - g.startX;
      if (Math.abs(dx) > 12) g.moved = true;
    }
  };

  const handleTouchEnd = (e) => {
    const g = gestureRef.current;
    const touch = e.changedTouches?.[0];

    if (g.mode === "swipe" && scale === 1 && touch) {
      const dx = touch.clientX - g.startX;
      if (Math.abs(dx) > 55 && safeImages.length > 1) {
        selectIndex(activeIndex + (dx < 0 ? 1 : -1));
        gestureRef.current.mode = null;
        return;
      }
    }

    if (
      (g.mode === "swipe" || g.mode === "pan") &&
      !g.moved &&
      e.touches.length === 0
    ) {
      const now = Date.now();
      if (now - lastTouchTapRef.current < 300) {
        lastTouchTapRef.current = 0;
        toggleDoubleTapZoom();
      } else {
        lastTouchTapRef.current = now;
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
      <button
        type="button"
        onClick={onClose}
        aria-label="Close lightbox"
        className="fixed top-4 right-4 z-20 p-2.5 rounded-full bg-black/70 border border-white/20 hover:bg-orange-500 text-white transition cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        className="relative flex-1 flex items-center justify-center overflow-hidden p-4 touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onDoubleClick={toggleDoubleTapZoom}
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