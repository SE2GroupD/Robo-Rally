import { Component, lazy, Suspense, type ReactNode } from 'react';
import { AVATAR_MAP } from '../../../data/avatars';
import type { AvatarId } from '../../../types/Board';

const RobotPreview3D = lazy(() => import('./RobotPreview3D'));

class PreviewFallback extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function RobotPreview({ avatarId }: { avatarId: number }) {
  const image = <img src={AVATAR_MAP[avatarId] ?? AVATAR_MAP[1]} alt="" className="robot-power-up h-24 w-24 object-contain" />;
  const supported = typeof WebGLRenderingContext !== 'undefined' && avatarId >= 1 && avatarId <= 6;
  return (
    <div
      aria-label={`Preview of robot ${avatarId}`}
      className="relative h-36 w-36 shrink-0 overflow-hidden rounded-xl bg-slate-950/60 ring-1 ring-hazard/25"
    >
      {supported ? (
        <PreviewFallback key={avatarId} fallback={image}>
          <Suspense fallback={image}>
            <RobotPreview3D avatarId={avatarId as AvatarId} />
          </Suspense>
        </PreviewFallback>
      ) : (
        <div className="flex h-full items-center justify-center">{image}</div>
      )}
    </div>
  );
}
