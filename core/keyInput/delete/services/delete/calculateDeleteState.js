
import { getLineLengthFromState } from '../../../../../utils/editorStateUtils.js';
import { calculateDeleteSelectionState } from '../common/calculateDeleteSelectionState.js';
import { calculateInternalDeleteState } from './calculateInternalDeleteState.js';
import { EditorLineModel } from '../../../../../model/editorLineModel.js';
import { cloneChunk, normalizeLineChunks } from '../../../../../utils/mergeUtils.js';

export function calculateDeleteState(currentState, lineIndex, offset, ranges = []) {
    // 1. 선택 영역 삭제
    if (ranges.length > 0 && (
        ranges.length > 1 ||
        ranges[0].startIndex !== ranges[0].endIndex
    )) {
        return {
            type: 'selection',
            ...calculateDeleteSelectionState(currentState, ranges)
        };
    }

    const currentLine = currentState[lineIndex];

    if (!currentLine) {
        return { type: 'noop', newState: currentState };
    }

    const currentLineLen = getLineLengthFromState(currentLine);

    // 2. 줄 병합
    if (offset === currentLineLen && lineIndex < currentState.length - 1) {
        return {
            type: 'line-merge',
            ...calculateNextLineMerge(currentState, lineIndex)
        };
    }

    // 3. 줄 내부 삭제
    const result = calculateInternalDeleteState(currentState, lineIndex, offset);

    if (result.newState === currentState) {
        return { type: 'noop', ...result };
    }

    return {
        type: 'internal-delete',
        ...result
    };
}

function calculateNextLineMerge(currentState, lineIndex) {
    const nextState = [...currentState];
    const currentLine = nextState[lineIndex];
    const nextLine = nextState[lineIndex + 1];

    if (!currentLine || !nextLine) {
        return { type: 'noop', newState: currentState };
    }

    const lastChunkIdx = Math.max(0, currentLine.chunks.length - 1);
    const lastChunk = currentLine.chunks[lastChunkIdx];

    const mergedChunks = [
        ...currentLine.chunks.map(cloneChunk),
        ...nextLine.chunks.map(cloneChunk)
    ];

    nextState[lineIndex] = EditorLineModel(
        currentLine.align,
        normalizeLineChunks(mergedChunks)
    );

    nextState.splice(lineIndex + 1, 1);

    return {
        newState: nextState,
        newPos: {
            lineIndex,
            anchor: {
                chunkIndex: lastChunk ? lastChunkIdx : 0,
                type: lastChunk?.type || 'text',
                offset: getLineLengthFromState(currentLine)
            }
        },
        deletedLineIndex: lineIndex + 1,
        updatedLineIndex: lineIndex
    };
}
