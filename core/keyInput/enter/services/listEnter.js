import { resolveEnterPosition, commitCursor } from '../utils/enterUtils.js';
import { calculateEnterState } from './calculateEnterState.js';
import { normalizeCursorData } from '../../../../utils/cursorUtils.js';
import { isLineEmpty } from '../../../../utils/emptyUtils.js';
import { EditorLineModel } from '../../../../model/editorLineModel.js';

/**
 * 리스트 전용 엔터 핸들러
 */
export function listEnter({ stateAPI, uiAPI, selectionAPI, containerId }) {

    const listState = stateAPI.get(containerId);
    const domRanges = selectionAPI.getDomSelection(containerId);

    console.log('[LIST ENTER A] 진입', {
        containerId,
        listState: structuredClone(listState),
        domRanges: structuredClone(domRanges),
        selectionContext: selectionAPI.getSelectionContext()
    });

    if (!listState || !domRanges) {
        console.warn('[LIST ENTER A-ERROR]', {
            hasListState: !!listState,
            hasDomRanges: !!domRanges
        });
        return;
    }

    const { lineIndex, offset } = resolveEnterPosition(listState, domRanges);

    console.log('[LIST ENTER B] 커서 위치 계산', {
        lineIndex,
        offset,
        targetLine: structuredClone(listState[lineIndex])
    });

    // =========================
    // 1️⃣ 빈 줄 → 리스트 탈출
    // =========================
    if (isLineEmpty(listState[lineIndex])) {
        console.log('[LIST ENTER C] 빈 줄 처리');
        lineEmptyPrcessEnter(stateAPI, selectionAPI, uiAPI, containerId, listState, lineIndex);
    } else {
        console.log('[LIST ENTER C] 일반 줄 처리');
        linePrcessEnter(stateAPI, selectionAPI, uiAPI, containerId, listState, lineIndex, offset);
    }
}


function linePrcessEnter(stateAPI, selectionAPI, uiAPI, containerId, listState, lineIndex, offset) {

    console.log('[LIST ENTER D] 계산 전', {
        containerId,
        lineIndex,
        offset,
        listState: structuredClone(listState)
    });

    const result = calculateEnterState(listState, lineIndex, offset, containerId);

    console.log('[LIST ENTER E] 계산 결과', {
        newState: structuredClone(result.newState),
        newPos: structuredClone(result.newPos)
    });

    // 리스트 상태 저장
    stateAPI.save(containerId, result.newState);

    console.log('[LIST ENTER F] 리스트 저장 후', {
        savedListState: structuredClone(stateAPI.get(containerId))
    });    

    const { mainKey, mainState, parentLineIndex } = findParentLineInMain(stateAPI, selectionAPI, containerId);

    console.log('[LIST ENTER G] 부모 라인 탐색', {
        mainKey,
        parentLineIndex,
        parentLine: structuredClone(mainState?.[parentLineIndex])
    });
    
    if (parentLineIndex !== -1) {
        const parentLine = mainState[parentLineIndex];
        const listChunk  = parentLine.chunks.find(c => c.id === containerId);

        // 리스트 데이터 동기화
        listChunk.data = result.newState.map((line, idx) => ({
            index: idx,
            line : line
        }));

        console.log('[LIST ENTER H] 부모 리스트 데이터 동기화', {
            listData: structuredClone(listChunk.data),
            listState: structuredClone(stateAPI.get(containerId))
        });        

        stateAPI.save(mainKey, mainState);
        uiAPI.renderLine(parentLineIndex, mainState[parentLineIndex], { key: mainKey });

    }

    // 커서 복원 (공통 처리)
    const finalPos = normalizeCursorData(result.newPos, containerId);
    commitCursor(finalPos, stateAPI, selectionAPI);

}

function lineEmptyPrcessEnter(stateAPI, selectionAPI, uiAPI, containerId, listState, lineIndex) {

    const parentId        = selectionAPI.findParentContainerId(containerId);
    const parentState     = [...stateAPI.get(parentId)];
    const listEl          = document.getElementById(containerId);
    const parentLineIndex = selectionAPI.getLineIndex(listEl);

    // 1. 리스트 내부에서 현재 빈 줄 제거
    const updatedListState = [...listState];
    updatedListState.splice(lineIndex, 1);

    // 새 일반 빈 라인 생성
    const newEmptyLine = EditorLineModel('left', [{
        type: 'text',
        text: '',
        style: { fontSize: '14px', fontFamily: 'Pretendard, sans-serif' }
    }]);

    let targetLineIndex;

    // =========================
    // CASE A: 리스트의 모든 항목이 비어서 리스트 자체를 일반 빈 줄로 교체해야 하는 경우
    // =========================
    if (updatedListState.length === 0) {
        // 기존 list 청크가 있던 parentLineIndex 자리를 일반 빈 라인으로 교체 (splice 1개 교체)
        parentState.splice(parentLineIndex, 1, newEmptyLine);
        stateAPI.save(parentId, parentState);

        // 리스트 컨테이너 상태 비우기 (또는 삭제 메서드가 있다면 stateAPI.remove(containerId))
        stateAPI.save(containerId, []);

        // 해당 라인만 일반 라인으로 다시 렌더링
        uiAPI.renderLine(parentLineIndex, newEmptyLine, { key: parentId });

        targetLineIndex = parentLineIndex;
    } 
    // =========================
    // CASE B: 리스트에 다른 항목이 남아있고, 빈 줄에서 엔터를 쳐서 리스트 밖(아래)으로 탈출하는 경우
    // =========================
    else {
        // 1) 리스트 상태 및 부모의 listChunk.data 동기화
        stateAPI.save(containerId, updatedListState);

        const parentLine = parentState[parentLineIndex];
        const listChunk  = parentLine.chunks.find(c => c.id === containerId);
        if (listChunk) {
            listChunk.data = updatedListState.map((line, idx) => ({
                index: idx,
                line: line
            }));
        }

        // 2) 리스트 다음 줄(parentLineIndex + 1)에 새 일반 빈 라인 삽입
        parentState.splice(parentLineIndex + 1, 0, newEmptyLine);
        stateAPI.save(parentId, parentState);

        // 3) 줄어든 리스트 다시 렌더링 + 새 일반 라인 삽입 및 렌더링
        uiAPI.renderLine(parentLineIndex, parentState[parentLineIndex], { key: parentId });
        uiAPI.insertLine(parentLineIndex + 1, newEmptyLine.align, parentId, newEmptyLine);
        uiAPI.renderLine(parentLineIndex + 1, newEmptyLine, { key: parentId });

        targetLineIndex = parentLineIndex + 1;
    }

    // 4. 커서 복원
    const finalPos = {
        containerId: parentId,
        lineIndex: targetLineIndex,
        anchor: { chunkIndex: 0, type: 'text', offset: 0 }
    };

    commitCursor(finalPos, stateAPI, selectionAPI);
}


function findParentLineInMain(stateAPI, selectionAPI, containerId) {
    const mainKey   = selectionAPI.getMainKey();
    const mainState = [...stateAPI.get(mainKey)];

    const parentLineIndex = mainState.findIndex(line =>
        line.chunks?.some(c => c.id === containerId)
    );

    return { mainKey, mainState, parentLineIndex };
}