import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);
const getDistance = (t1, t2) =>
  Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

const DOUBLE_TAP_DELAY = 320;
const TAP_MOVE_THRESHOLD = 12;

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
  const [isInteracting, setIsInteracting] = useState(false);

  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const pointersRef = useRef(new Map());
  const gestureRef = useRef({
    mode: null, // "pan" | "swipe" | "pinch"
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    startDist: 0,
    startScale: 1,
    moved: false,
  });

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const resetTransform = useCallback(() => {
    scaleRef.current = 1;
    offsetRef.current = { x: 0, y: 0 };
    lastTapRef.current = { time: 0, x: 0, y: 0 };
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

  const toggleZoom = (clientX, clientY) => {
    if (scaleRef.current > 1) {
      resetTransform();
      return;
    }

    const nextScale = 2.2;
    const rect = gestureRef.current.stageRect;
    let nextOffset = { x: 0, y: 0 };

    if (rect && typeof clientX === "number" && typeof clientY === "number") {
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const maxPan = (nextScale - 1) * 140;
      nextOffset = {
        x: clamp((centerX - clientX) * 0.65, -maxPan, maxPan),
        y: clamp((centerY - clientY) * 0.65, -maxPan, maxPan),
      };
    }

    scaleRef.current = nextScale;
    offsetRef.current = nextOffset;
    setScale(nextScale);
    setOffset(nextOffset);
  };

  const startPinchFromPointers = (stageRect) => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
    const dist = getDistance(pts[0], pts[1]);
    gestureRef.current = {
      mode: "pinch",
      startDist: dist,
      startScale: scaleRef.current,
      startX: 0,
      startY: 0,
      originX: offsetRef.current.x,
      originY: offsetRef.current.y,
      moved: true,
      stageRect,
    };
    lastTapRef.current = { time: 0, x: 0, y: 0 };
    setIsInteracting(true);
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const stageRect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    if (pointersRef.current.size >= 2) {
      startPinchFromPointers(stageRect);
      return;
    }

    const currentScale = scaleRef.current;
    gestureRef.current = {
      mode: currentScale > 1 ? "pan" : "swipe",
      startX: e.clientX,
      startY: e.clientY,
      originX: offsetRef.current.x,
      originY: offsetRef.current.y,
      startDist: 0,
      startScale: currentScale,
      moved: false,
      stageRect,
    };
    setIsInteracting(true);
  };

  const handlePointerMove = (e) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, {
      clientX: e.clientX,
      clientY: e.clientY,
    });

    const g = gestureRef.current;

    if (pointersRef.current.size >= 2) {
      if (g.mode !== "pinch") {
        startPinchFromPointers(
          g.stageRect || e.currentTarget.getBoundingClientRect()
        );
        return;
      }
      const pts = Array.from(pointersRef.current.values());
      const dist = getDistance(pts[0], pts[1]);
      if (g.startDist > 0) {
        const nextScale = clamp(
          Number(((dist / g.startDist) * g.startScale).toFixed(2)),
          1,
          3.5
        );
        scaleRef.current = nextScale;
        setScale(nextScale);
        if (nextScale === 1) {
          offsetRef.current = { x: 0, y: 0 };
          setOffset({ x: 0, y: 0 });
        }
      }
      return;
    }

    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (Math.hypot(dx, dy) > TAP_MOVE_THRESHOLD) {
      g.moved = true;
    }

    if (g.mode === "pan" && scaleRef.current > 1) {
      const maxPan = (scaleRef.current - 1) * 140;
      const nextOffset = {
        x: clamp(g.originX + dx, -maxPan, maxPan),
        y: clamp(g.originY + dy, -maxPan, maxPan),
      };
      offsetRef.current = nextOffset;
      setOffset(nextOffset);
    }
  };

  const finishPointer = (e, allowTapCheck) => {
    const g = gestureRef.current;
    const wasPinch = g.mode === "pinch";
    const dx = e.clientX - g.startX;

    pointersRef.current.delete(e.pointerId);

    if (pointersRef.current.size === 1 && wasPinch) {
      const remaining = Array.from(pointersRef.current.values())[0];
      gestureRef.current = {
        mode: scaleRef.current > 1 ? "pan" : "swipe",
        startX: remaining.clientX,
        startY: remaining.clientY,
        originX: offsetRef.current.x,
        originY: offsetRef.current.y,
        startDist: 0,
        startScale: scaleRef.current,
        moved: true,
        stageRect: g.stageRect,
      };
      return;
    }

    if (pointersRef.current.size === 0) {
      setIsInteracting(false);
    }

    if (!allowTapCheck || wasPinch) return;

    if (g.mode === "swipe" && scaleRef.current === 1 && g.moved) {
      if (Math.abs(dx) > 55 && safeImages.length > 1) {
        selectIndex(activeIndex + (dx < 0 ? 1 : -1));
        gestureRef.current.mode = null;
        return;
      }
    }

    if (!g.moved && pointersRef.current.size === 0) {
      const now = Date.now();
      const prev = lastTapRef.current;
      const isCloseInTime = prev.time > 0 && now - prev.time < DOUBLE_TAP_DELAY;
      const isCloseInSpace = Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 42;

      if (isCloseInTime && isCloseInSpace) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        toggleZoom(e.clientX, e.clientY);
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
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
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => finishPointer(e, true)}
        onPointerCancel={(e) => finishPointer(e, false)}
        onDoubleClick={(e) => toggleZoom(e.clientX, e.clientY)}
      >
        {safeImages.length > 1 && scale === 1 && (
          <>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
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
              onPointerDown={(e) => e.stopPropagation()}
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
            transition: isInteracting ? "none" : "transform 180ms ease-out",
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