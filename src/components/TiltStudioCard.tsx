'use client';

import React, { useRef, useState } from 'react';

interface TiltStudioCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}

/**
 * Interactive 3D perspective-tilting glass card with subtle cursor-tracking specular sheen.
 * Hardware-accelerated CSS transform with calm, studio-tuned maximum deflection (±4.5°).
 */
export function TiltStudioCard({ children, className = '', onClick }: TiltStudioCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState(
    'perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)'
  );
  const [spot, setSpot] = useState<{ x: number; y: number; visible: boolean }>({
    x: 50,
    y: 50,
    visible: false,
  });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rotY = (px - 0.5) * 8.5;
    const rotX = (0.5 - py) * 8.5;
    setTransform(
      `perspective(900px) rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) translateZ(4px)`
    );
    setSpot({ x: px * 100, y: py * 100, visible: true });
  };

  const handleLeave = () => {
    setTransform('perspective(900px) rotateX(0deg) rotateY(0deg) translateZ(0px)');
    setSpot((s) => ({ ...s, visible: false }));
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onClick={onClick}
      style={{
        transform,
        transition: spot.visible
          ? 'transform 90ms cubic-bezier(0.2, 0.8, 0.2, 1)'
          : 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
        transformStyle: 'preserve-3d',
      }}
      className={`relative overflow-hidden ${className}`}
    >
      {/* Subtle cursor-tracking specular light sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: spot.visible ? 1 : 0,
          background: `radial-gradient(280px circle at ${spot.x}% ${spot.y}%, rgba(34, 197, 139, 0.14), rgba(255,255,255,0.03) 45%, transparent 72%)`,
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
