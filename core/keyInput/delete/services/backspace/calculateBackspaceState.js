import { calculateInternalDeleteState } from './calculateInternalDeleteState.js';
import { calculateDeleteSelectionState } from '../common/calculateDeleteSelectionState.js';
import { EditorLineModel } from '../../../../../model/editorLineModel.js';
import { chunkRegistry } from '../../../../chunk/chunkRegistry.js';
import { cloneChunk, normalizeLineChunks } from '../../../../../utils/mergeUtils.js';

export function calculateBackspaceState(
    currentState,
    lineIndex,
    offset,
    ranges = [],
    stateAPI
) {
    // 1. 선택 영역 삭제
    if (
        ranges.length > 0 &&
        (ranges.length > 1 ||
            ranges[0].startIndex !== ranges[0].endIndex)
    ) {
        return calculateDeleteSelectionState(currentState, ranges);
    }

    // 2. 줄의 시작 위치에서 Backspace → 이전 줄과 병합
    if (offset === 0 && lineIndex > 0) {
        const prevLine = currentState[lineIndex - 1];
        const firstChunk = prevLine?.chunks?.[0];

        if (firstChunk?.type === 'unorderedList') {
            const lineActiveKey = firstChunk.id;
            const prevLineState = stateAPI.get(lineActiveKey);

            if (!prevLineState?.length) {
                return { type: 'noop', newState: currentState };
            }

            return performListLineMerge(
                currentState,
                lineIndex,
                prevLineState,
                lineActiveKey
            );
        }

        return performLineMerge(currentState, lineIndex);
    }

    // 3. 현재 줄 내부 삭제
    return calculateInternalDeleteState(
        currentState,
        lineIndex,
        offset
    );
}

/**
 * 일반 줄 병합
 */
function performLineMerge(currentState, lineIndex) {
    const nextState = [...currentState];
    const prevLine = nextState[lineIndex - 1];
    const currentLine = nextState[lineIndex];

    if (!prevLine || !currentLine) {
        return { type: 'noop', newState: currentState };
    }

    const lastChunkIdx = Math.max(0, prevLine.chunks.length - 1);
    const lastChunk = prevLine.chunks[lastChunkIdx];

    const lastChunkLen = lastChunk
        ? chunkRegistry.get(lastChunk.type).getLength(lastChunk)
        : 0;

    const mergedChunks = [
        ...prevLine.chunks.map(cloneChunk),
        ...currentLine.chunks.map(cloneChunk)
    ];

    nextState[lineIndex - 1] = EditorLineModel(
        prevLine.align,
        normalizeLineChunks(mergedChunks)
    );

    nextState.splice(lineIndex, 1);

    return {
        type: 'line-merge',
        newState: nextState,
        newPos: {
            lineIndex: lineIndex - 1,
            anchor: {
                chunkIndex: lastChunkIdx,
                type: lastChunk?.type || 'text',
                offset: lastChunkLen
            }
        },
        deletedLineIndex: lineIndex,
        updatedLineIndex: lineIndex - 1
    };
}

/**
 * 리스트 마지막 LI와 메인 에디터 줄 병합
 */
function performListLineMerge(
    currentState,
    lineIndex,
    prevLineState,
    lineActiveKey
) {
    const nextState = [...currentState];
    const currentLine = nextState[lineIndex];
    const nextLineState = [...prevLineState];

    const lastListIndex = nextLineState.length - 1;
    const prevLine = nextLineState[lastListIndex];

    if (!currentLine || !prevLine) {
        return { type: 'noop', newState: currentState };
    }

    const lastChunkIdx = Math.max(0, prevLine.chunks.length - 1);
    const lastChunk = prevLine.chunks[lastChunkIdx];

    const lastChunkLen = lastChunk
        ? chunkRegistry.get(lastChunk.type).getLength(lastChunk)
        : 0;

    const mergedChunks = [
        ...prevLine.chunks.map(cloneChunk),
        ...currentLine.chunks.map(cloneChunk)
    ];

    nextLineState[lastListIndex] = EditorLineModel(
        prevLine.align,
        normalizeLineChunks(mergedChunks)
    );

    nextState.splice(lineIndex, 1);

    return {
        type: 'list-merge',
        newState: nextState,
        nextLineState,
        lineActiveKey,
        newPos: {
            lineIndex: lastListIndex,
            anchor: {
                chunkIndex: lastChunkIdx,
                type: lastChunk?.type || 'text',
                offset: lastChunkLen
            }
        },
        deletedLineIndex: lineIndex,
        updatedLineIndex: lineIndex - 1
    };
}