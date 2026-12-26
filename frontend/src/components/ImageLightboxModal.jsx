import React, { useState, useEffect, useRef, useCallback } from "react";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

const clamp = (val, min, max) => Math.min(Math.max(val, min), max);
const getDistance = (t1, t2) =>
  Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
const getMidpoint = (t1, t2) => ({
  x: (t1.clientX + t2.clientX) / 2,
  y: (t1.clientY + t2.clientY) / 2,
});

const DOUBLE_TAP_DELAY = 300;
const TAP_MOVE_THRESHOLD = 12;
const DOUBLE_TAP_ZOOM_SCALE = 2.2;
const MIN_SCALE = 1;
const MAX_SCALE = 4;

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
  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const rafIdRef = useRef(null);
  const pendingTransformRef = useRef(null);

  const stageMetricsRef = useRef({
    rect: null,
    baseW: 360,
    baseH: 360,
  });

  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const suppressMouseDblClickUntilRef = useRef(0);
  const touchStateRef = useRef({
    mode: null, // "swipe" | "pan" | "pinch"
    startX: 0,
    startY: 0,
    originX: 0,
    originY: 0,
    startDist: 0,
    startScale: 1,
    startMidX: 0,
    startMidY: 0,
    moved: false,
    hadMultiTouch: false,
  });

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  const flushTransform = useCallback(() => {
    rafIdRef.current = null;
    const next = pendingTransformRef.current;
    if (!next) return;
    scaleRef.current = next.scale;
    offsetRef.current = next.offset;
    setScale(next.scale);
    setOffset(next.offset);
  }, []);

  const scheduleTransform = useCallback(
    (nextScale, nextOffset) => {
      pendingTransformRef.current = { scale: nextScale, offset: nextOffset };
      if (rafIdRef.current === null) {
        rafIdRef.current = window.requestAnimationFrame(flushTransform);
      }
    },
    [flushTransform]
  );

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const refreshStageMetrics = useCallback(() => {
    const stageRect = stageRef.current?.getBoundingClientRect() || null;
    const imgRect = imgRef.current?.getBoundingClientRect() || null;
    const currentScale = scaleRef.current || 1;
    const baseW =
      imgRect && imgRect.width > 0
        ? imgRect.width / currentScale
        : stageRect?.width || 360;
    const baseH =
      imgRect && imgRect.height > 0
        ? imgRect.height / currentScale
        : stageRect?.height || 360;

    stageMetricsRef.current = { rect: stageRect, baseW, baseH };
  }, []);

  const getPanBounds = useCallback((targetScale) => {
    if (targetScale <= 1) return { maxX: 0, maxY: 0 };
    const { rect, baseW, baseH } = stageMetricsRef.current;
    const stageW = rect?.width || baseW;
    const stageH = rect?.height || baseH;

    return {
      maxX: Math.max(40, (baseW * targetScale - stageW) / 2 + 60),
      maxY: Math.max(40, (baseH * targetScale - stageH) / 2 + 60),
    };
  }, []);

  const resetTransform = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    pendingTransformRef.current = null;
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

  const toggleZoomAtPoint = (clientX, clientY) => {
    if (scaleRef.current > 1.01) {
      resetTransform();
      return;
    }

    refreshStageMetrics();
    const nextScale = DOUBLE_TAP_ZOOM_SCALE;
    const stageRect = stageMetricsRef.current.rect;
    let nextOffset = { x: 0, y: 0 };

    if (stageRect && typeof clientX === "number" && typeof clientY === "number") {
      const centerX = stageRect.left + stageRect.width / 2;
      const centerY = stageRect.top + stageRect.height / 2;
      const { maxX, maxY } = getPanBounds(nextScale);
      nextOffset = {
        x: clamp((centerX - clientX) * (nextScale - 1), -maxX, maxX),
        y: clamp((centerY - clientY) * (nextScale - 1), -maxY, maxY),
      };
    }

    scheduleTransform(nextScale, nextOffset);
  };

  const initPinchState = (touches) => {
    refreshStageMetrics();
    const dist = Math.max(1, getDistance(touches[0], touches[1]));
    const mid = getMidpoint(touches[0], touches[1]);
    touchStateRef.current = {
      mode: "pinch",
      startX: 0,
      startY: 0,
      originX: offsetRef.current.x,
      originY: offsetRef.current.y,
      startDist: dist,
      startScale: scaleRef.current,
      startMidX: mid.x,
      startMidY: mid.y,
      moved: true,
      hadMultiTouch: true,
    };
    lastTapRef.current = { time: 0, x: 0, y: 0 };
    setIsInteracting(true);
  };

  const handleTouchStart = (e) => {
    suppressMouseDblClickUntilRef.current = Date.now() + 700;

    if (e.touches.length >= 2) {
      initPinchState(e.touches);
      return;
    }

    if (e.touches.length === 1) {
      refreshStageMetrics();
      const t = e.touches[0];
      const currentScale = scaleRef.current;
      touchStateRef.current = {
        mode: currentScale > 1.01 ? "pan" : "swipe",
        startX: t.clientX,
        startY: t.clientY,
        originX: offsetRef.current.x,
        originY: offsetRef.current.y,
        startDist: 0,
        startScale: currentScale,
        startMidX: t.clientX,
        startMidY: t.clientY,
        moved: false,
        hadMultiTouch: false,
      };
      setIsInteracting(true);
    }
  };

  const handleTouchMove = (e) => {
    const s = touchStateRef.current;

    if (e.touches.length >= 2) {
      e.preventDefault();
      const dist = getDistance(e.touches[0], e.touches[1]);
      const mid = getMidpoint(e.touches[0], e.touches[1]);

      if (s.mode !== "pinch" || s.startDist <= 0) {
        initPinchState(e.touches);
        return;
      }

      const nextScale = clamp((dist / s.startDist) * s.startScale, MIN_SCALE, MAX_SCALE);
      const stageRect = stageMetricsRef.current.rect;
      const centerX = stageRect ? stageRect.left + stageRect.width / 2 : mid.x;
      const centerY = stageRect ? stageRect.top + stageRect.height / 2 : mid.y;

      const ratio = s.startScale > 0 ? nextScale / s.startScale : 1;
      const focalX = s.startMidX - centerX - s.originX;
      const focalY = s.startMidY - centerY - s.originY;

      const nextX = mid.x - centerX - focalX * ratio;
      const nextY = mid.y - centerY - focalY * ratio;

      const { maxX, maxY } = getPanBounds(nextScale);
      const nextOffset =
        nextScale <= 1.01
          ? { x: 0, y: 0 }
          : {
              x: clamp(nextX, -maxX, maxX),
              y: clamp(nextY, -maxY, maxY),
            };

      scheduleTransform(nextScale, nextOffset);
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      const dx = t.clientX - s.startX;
      const dy = t.clientY - s.startY;

      if (Math.hypot(dx, dy) > TAP_MOVE_THRESHOLD) {
        s.moved = true;
      }

      if (s.mode === "pan" && scaleRef.current > 1.01) {
        e.preventDefault();
        const { maxX, maxY } = getPanBounds(scaleRef.current);
        scheduleTransform(scaleRef.current, {
          x: clamp(s.originX + dx, -maxX, maxX),
          y: clamp(s.originY + dy, -maxY, maxY),
        });
      }
    }
  };

  const handleTouchEnd = (e) => {
    const s = touchStateRef.current;
    const touch = e.changedTouches?.[0];

    if (e.touches.length === 1 && s.mode === "pinch") {
      const remaining = e.touches[0];
      touchStateRef.current = {
        ...s,
        mode: scaleRef.current > 1.01 ? "pan" : "swipe",
        startX: remaining.clientX,
        startY: remaining.clientY,
        originX: offsetRef.current.x,
        originY: offsetRef.current.y,
        moved: true,
      };
      return;
    }

    if (e.touches.length > 0) return;

    setIsInteracting(false);
    suppressMouseDblClickUntilRef.current = Date.now() + 700;

    if (s.mode === "pinch" || s.hadMultiTouch) {
      if (scaleRef.current <= 1.05) {
        resetTransform();
      }
      touchStateRef.current.mode = null;
      return;
    }

    if (s.mode === "swipe" && scaleRef.current <= 1.01 && touch && s.moved) {
      const dx = touch.clientX - s.startX;
      const dy = touch.clientY - s.startY;
      if (
        Math.abs(dx) > 55 &&
        Math.abs(dx) > Math.abs(dy) &&
        safeImages.length > 1
      ) {
        selectIndex(activeIndex + (dx < 0 ? 1 : -1));
        touchStateRef.current.mode = null;
        return;
      }
    }

    if (!s.moved && touch) {
      const now = Date.now();
      const prev = lastTapRef.current;
      const isDoubleTap =
        prev.time > 0 &&
        now - prev.time <= DOUBLE_TAP_DELAY &&
        Math.hypot(touch.clientX - prev.x, touch.clientY - prev.y) <= 48;

      if (isDoubleTap) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        toggleZoomAtPoint(touch.clientX, touch.clientY);
      } else {
        lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };
      }
    }

    touchStateRef.current.mode = null;
  };

  const handleDoubleClick = (e) => {
    if (Date.now() < suppressMouseDblClickUntilRef.current) return;
    toggleZoomAtPoint(e.clientX, e.clientY);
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
        ref={stageRef}
        className="relative flex-1 flex items-center justify-center overflow-hidden p-4 touch-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onDoubleClick={handleDoubleClick}
      >
        {safeImages.length > 1 && scale <= 1.01 && (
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
          ref={imgRef}
          src={currentSrc}
          alt={`${title} - view ${activeIndex + 1}`}
          draggable={false}
          onLoad={refreshStageMetrics}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
            transformOrigin: "center center",
            willChange: "transform",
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