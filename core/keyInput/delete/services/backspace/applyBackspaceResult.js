import { normalizeCursorData } from '../../../../../utils/cursorUtils.js';
import { updateLine } from '../common/updateLine.js';

export function applyBackspaceResult(activeKey, result, deps) {
    if (!result) return false;

    switch (result.type) {
        case 'noop':
            return false;

        case 'list-merge':
            return applyListLineMerge(activeKey, result, deps);

        case 'line-merge':
        case 'internal-delete':
        case 'selection':
            updateLine(activeKey, result, deps);
            return true;

        default:
            return false;
    }
}

/**
 * 리스트 내부로 메인 에디터의 줄을 병합
 */
function applyListLineMerge(activeKey, result, {
    stateAPI,
    uiAPI,
    selectionAPI
}) {
    const {
        newState,
        nextLineState,
        newPos,
        deletedLineIndex,
        lineActiveKey
    } = result;

    const mainContainer = document.getElementById(activeKey);
    const listContainer = document.getElementById(lineActiveKey);

    if (
        !mainContainer ||
        !listContainer ||
        !nextLineState?.length
    ) {
        return false;
    }

    const lastLiIndex = nextLineState.length - 1;
    const targetLi = listContainer.children[lastLiIndex];

    if (!targetLi) return false;

    // 1. 테이블 DOM 수거
    const lineEl = mainContainer.children[deletedLineIndex];

    const movingTablePool = lineEl
        ? Array.from(lineEl.getElementsByClassName('chunk-table'))
        : [];

    // 2. 상태 저장
    stateAPI.save(activeKey, newState);
    stateAPI.save(lineActiveKey, nextLineState);

    // 3. 메인 에디터 줄 제거
    if (lineEl) {
        uiAPI.removeLine(deletedLineIndex, activeKey);
    }

    // 4. 리스트 마지막 LI 렌더링
    uiAPI.renderLine(lastLiIndex, nextLineState[lastLiIndex], {
        key: lineActiveKey,
        targetElement: targetLi,
        pool: movingTablePool
    });

    // 5. 메인 에디터 인덱스 갱신
    Array.from(mainContainer.children).forEach((child, index) => {
        child.setAttribute('data-line-index', index);
    });

    // 6. 리스트 내부 커서 복구
    const finalPos = normalizeCursorData({
        ...newPos,
        lineIndex: lastLiIndex,
        containerId: lineActiveKey
    }, lineActiveKey);

    if (finalPos) {
        stateAPI.saveCursor(finalPos);
        selectionAPI.refreshActiveKeys();
        selectionAPI.restoreCursor(finalPos);
    }

    movingTablePool.length = 0;

    return true;
}

/**
 * 빈 리스트 컨테이너 제거
 */
export function removeEmptyListContainer(e, {
    stateAPI,
    uiAPI,
    selectionAPI
}, currentState, activeKey, container) {
    if (!currentState?.length) return false;

    const chunks = currentState[0]?.chunks || [];

    // 이미지, 테이블 등 비텍스트 청크가 있으면 빈 리스트가 아님
    if (chunks.some(chunk => chunk.type !== 'text')) {
        return false;
    }

    const rawText = chunks
        .map(chunk => chunk.text || '')
        .join('');

    const cleanedText = rawText.replace(/[\u200B\u200C\u200D\uFEFF]/g, '');

    if (cleanedText.length > 0) return false;

    // 1. 부모 에디터 확인
    const lineIndex = Number(container.getAttribute('data-line-index'));
    const parentKey = selectionAPI.getMainKey();
    const mainEditor = document.getElementById(parentKey);

    if (
        !Number.isInteger(lineIndex) ||
        !parentKey ||
        !mainEditor
    ) {
        return false;
    }

    const movingTablePool = Array.from(
        container.getElementsByClassName('chunk-table')
    );

    // 2. 부모 에디터와 리스트 상태 제거
    stateAPI.deleteLine(lineIndex, parentKey, {
        saveHistory: false
    });

    stateAPI.delete(activeKey, {
        saveHistory: true
    });

    // 3. 부모 에디터 DOM 제거
    uiAPI.removeLine(lineIndex, parentKey);

    const updatedParentState = stateAPI.get(parentKey);

    // 4. 부모 에디터 인덱스 및 DOM 동기화
    Array.from(mainEditor.children).forEach((child, index) => {
        child.setAttribute('data-line-index', index);

        if (index === lineIndex && updatedParentState[index]) {
            uiAPI.renderLine(index, updatedParentState[index], {
                key: parentKey,
                targetElement: child,
                pool: movingTablePool
            });
        }
    });

    // 5. 커서 위치 계산
    let targetPos;

    if (updatedParentState[lineIndex]) {
        targetPos = {
            lineIndex,
            offset: 0
        };
    } else {
        const prevIndex = Math.max(0, lineIndex - 1);
        const prevLine = updatedParentState[prevIndex];

        const prevText = (prevLine?.chunks || [])
            .filter(chunk => chunk.type === 'text')
            .map(chunk => chunk.text || '')
            .join('')
            .replace(/[\u200B\u200C\u200D\uFEFF]/g, '');

        targetPos = {
            lineIndex: prevIndex,
            offset: prevText.length
        };
    }

    // 6. 마무리
    uiAPI.ensureFirstLine(parentKey);

    const finalPos = normalizeCursorData({
        ...targetPos,
        containerId: parentKey
    }, parentKey);

    selectionAPI.refreshActiveKeys();

    if (finalPos) {
        stateAPI.saveCursor(finalPos);
        selectionAPI.restoreCursor(finalPos);
    }

    movingTablePool.length = 0;

    e.preventDefault();
    return true;
}