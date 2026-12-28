import { shouldPreventDeletion } from '../services/common/shouldPreventDeletion.js';
import { resolveBackspacePosition } from '../services/backspace/resolveBackspacePosition.js';
import { calculateBackspaceState } from '../services/backspace/calculateBackspaceState.js';
import {
    applyBackspaceResult,
    removeEmptyListContainer
} from '../services/backspace/applyBackspaceResult.js';

export function executeBackspace(e, { stateAPI, uiAPI, selectionAPI }) {
    const activeKey = selectionAPI.getActiveKey();
    if (!activeKey) return;

    const currentState = stateAPI.get(activeKey);
    if (!currentState?.length) return;

    const deps = { stateAPI, uiAPI, selectionAPI };

    // 1. 빈 리스트 컨테이너 제거
    if (activeKey.startsWith('list-') && currentState.length === 1) {
        const container = document.getElementById(activeKey);

        if (container && removeEmptyListContainer(
            e, deps, currentState, activeKey, container
        )) {
            return;
        }
    }

    // 2. DOM Selection 확인
    const domRanges = selectionAPI.getDomSelection(activeKey);
    if (!domRanges?.length) return;

    const firstDomRange = domRanges[0];
    const isSelection =
        domRanges.length > 1 ||
        firstDomRange.startIndex !== firstDomRange.endIndex;

    // 3. 삭제 방지
    if (shouldPreventDeletion(
        currentState,
        activeKey,
        firstDomRange,
        isSelection,
        'backspace',
        e
    )) {
        return;
    }

    // 4. 삭제 위치 계산
    const { lineIndex, offset, ranges } =
        resolveBackspacePosition(
            currentState,
            selectionAPI,
            domRanges,
            isSelection
        );

    // 5. State 계산
    const result = calculateBackspaceState(
        currentState,
        lineIndex,
        offset,
        ranges,
        stateAPI
    );

    // 6. 결과 적용
    applyBackspaceResult(activeKey, result, deps);
}