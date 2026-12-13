import { KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core';
import type { KeyboardCoordinateGetter, useDraggable } from '@dnd-kit/core';
import type { PointerEvent, SyntheticEvent, TouchEvent } from 'react';

const interactive =
    'a, button, input, label, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="combobox"], [role="menuitem"]';

export function canUseDragSurface({ target, currentTarget }: Pick<SyntheticEvent, 'target' | 'currentTarget'>) {
    if (!(target instanceof Element) || !(currentTarget instanceof Element) || !currentTarget.contains(target)) {
        return false;
    }

    if (target.closest('[data-drag-ignore], .drag-ignore')) return false;
    const control = target.closest(interactive);

    return !control || !currentTarget.contains(control) || control.hasAttribute('data-drag-surface');
}

export function dragSurfaceListeners(listeners: ReturnType<typeof useDraggable>['listeners']) {
    if (!listeners) return;

    return {
        onPointerDown(event: PointerEvent<HTMLElement>) {
            if (event.pointerType !== 'touch' && canUseDragSurface(event)) listeners.onPointerDown?.(event);
        },
        onTouchStart(event: TouchEvent<HTMLElement>) {
            if (canUseDragSurface(event)) listeners.onTouchStart?.(event);
        },
    };
}

export function useSurfaceDragSensors(coordinateGetter?: KeyboardCoordinateGetter) {
    const pointer = useSensor(PointerSensor, { activationConstraint: { distance: 6 } });
    const touch = useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } });
    const keyboard = useSensor(KeyboardSensor, { coordinateGetter });

    return useSensors(pointer, touch, coordinateGetter ? keyboard : undefined);
}
