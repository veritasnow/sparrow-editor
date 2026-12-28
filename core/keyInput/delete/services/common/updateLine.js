import { normalizeCursorData } from '../../../../../utils/cursorUtils.js';

export function updateLine(activeKey, result, {
    stateAPI,
    uiAPI,
    selectionAPI
}) {
    const {
        newState,
        newPos,
        deletedLineIndex,
        updatedLineIndex
    } = result;

    const container = document.getElementById(activeKey);
    if (!container) return;

    // 1. 상태 저장
    stateAPI.save(activeKey, newState);

    const movingTablePool = [];

    // 2. 업데이트될 라인의 테이블 수거
    if (updatedLineIndex !== null && updatedLineIndex !== undefined) {
        const currentLineEl = container.children[updatedLineIndex];

        if (currentLineEl) {
            movingTablePool.push(
                ...Array.from(currentLineEl.getElementsByClassName('chunk-table'))
            );
        }
    }

    // 3. 삭제될 라인 및 테이블 수거
    if (deletedLineIndex !== null && deletedLineIndex !== undefined) {
        const startIdx = typeof deletedLineIndex === 'object'
            ? deletedLineIndex.start
            : deletedLineIndex;

        const count = typeof deletedLineIndex === 'object'
            ? (deletedLineIndex.count || 1)
            : 1;

        for (let i = count - 1; i >= 0; i--) {
            const targetIdx = startIdx + i;
            const lineEl = container.children[targetIdx];

            if (lineEl) {
                movingTablePool.push(
                    ...Array.from(lineEl.getElementsByClassName('chunk-table'))
                );

                uiAPI.removeLine(targetIdx, activeKey);
            }
        }
    }

    // 4. 변경된 라인 렌더링
    if (
        updatedLineIndex !== null &&
        updatedLineIndex !== undefined &&
        newState[updatedLineIndex]
    ) {
        const targetElement = container.children[updatedLineIndex];

        uiAPI.renderLine(updatedLineIndex, newState[updatedLineIndex], {
            key: activeKey,
            targetElement,
            pool: movingTablePool
        });
    }

    // 5. 공통 마무리
    uiAPI.ensureFirstLine(activeKey);

    const finalPos = normalizeCursorData({
        ...newPos,
        containerId: activeKey
    }, activeKey);

    if (finalPos) {
        stateAPI.saveCursor(finalPos);
        selectionAPI.restoreCursor(finalPos);
    }

    movingTablePool.length = 0;
}