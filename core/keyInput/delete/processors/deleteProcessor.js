
import { shouldPreventDeletion } from '../services/common/shouldPreventDeletion.js';
import { resolveTargetPosition } from '../services/delete/resolveTargetPosition.js';
import { calculateDeleteState } from '../services/delete/calculateDeleteState.js';
import { updateLine } from '../services/common/updateLine.js';

export function executeDelete(e, {
    stateAPI,
    uiAPI,
    selectionAPI
}) {
    const activeKey = selectionAPI.getActiveKey();
    if (!activeKey) return;

    const currentState = stateAPI.get(activeKey);
    if (!currentState?.length) return;

    // 1. DOM Selection 확보
    const domRanges = selectionAPI.getDomSelection(activeKey);
    if (!domRanges?.length) return;

    const firstRange = domRanges[0];

    const isSelection =
        domRanges.length > 1 ||
        firstRange.startIndex !== firstRange.endIndex;

    // 2. 삭제 방지
    if (shouldPreventDeletion(
        currentState,
        activeKey,
        firstRange,
        isSelection,
        'delete',
        e
    )) {
        return;
    }

    // 3. 삭제 위치 및 상태 계산
    const {
        lineIndex,
        offset,
        ranges
    } = resolveTargetPosition(
        currentState,
        domRanges,
        isSelection
    );

    const result = calculateDeleteState(
        currentState,
        lineIndex,
        offset,
        ranges
    );

    if (result.type === 'noop') return;

    // 4. 결과 반영
    updateLine(activeKey, result, {
        stateAPI,
        uiAPI,
        selectionAPI
    });
}
