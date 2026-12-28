import { EditorLineModel } from '../../../../../model/editorLineModel.js';
import {
    splitChunkByOffset,
    cloneChunk,
    normalizeLineChunks
} from '../../../../../utils/mergeUtils.js';
import { chunkRegistry } from '../../../../chunk/chunkRegistry.js';

export function calculateDeleteSelectionState(editorState, ranges) {
    if (!ranges?.length) {
        return {
            type: 'noop',
            newState: editorState
        };
    }

    const startRange = ranges[0];
    const endRange = ranges[ranges.length - 1];

    const {
        lineIndex: startLineIdx,
        startIndex: startOffset
    } = startRange;

    const {
        lineIndex: endLineIdx,
        endIndex: endOffset
    } = endRange;

    const startLine = editorState[startLineIdx];
    const endLine = editorState[endLineIdx];

    if (!startLine || !endLine) {
        return {
            type: 'noop',
            newState: editorState
        };
    }

    const newState = [...editorState];

    let beforeChunks = [];
    let afterChunks = [];

    // 1. 시작 라인의 선택 영역 이전 청크
    let acc = 0;

    startLine.chunks.forEach(chunk => {
        const handler = chunkRegistry.get(chunk.type);
        const len = handler.getLength(chunk);

        if (acc + len <= startOffset) {
            beforeChunks.push(cloneChunk(chunk));
        } else if (acc < startOffset) {
            const { before } = splitChunkByOffset(
                chunk,
                startOffset - acc,
                len
            );

            beforeChunks.push(...before);
        }

        acc += len;
    });

    // 2. 끝 라인의 선택 영역 이후 청크
    acc = 0;

    endLine.chunks.forEach(chunk => {
        const handler = chunkRegistry.get(chunk.type);
        const len = handler.getLength(chunk);

        if (acc >= endOffset) {
            afterChunks.push(cloneChunk(chunk));
        } else if (acc < endOffset && acc + len > endOffset) {
            const { after } = splitChunkByOffset(
                chunk,
                0,
                endOffset - acc
            );

            afterChunks.push(...after);
        }

        acc += len;
    });

    // 3. 선택 영역 제거 및 줄 병합
    const finalChunks = normalizeLineChunks([
        ...beforeChunks,
        ...afterChunks
    ]);

    newState[startLineIdx] = EditorLineModel(
        startLine.align,
        finalChunks
    );

    const deleteCount = endLineIdx - startLineIdx;

    if (deleteCount > 0) {
        newState.splice(startLineIdx + 1, deleteCount);
    }

    // 4. 실제 청크 기준 커서 위치 계산
    const anchor = getSelectionAnchor(finalChunks, startOffset);

    return {
        type: 'selection',
        newState,
        newPos: {
            lineIndex: startLineIdx,
            anchor
        },
        deletedLineIndex: deleteCount > 0
            ? {
                start: startLineIdx + 1,
                count: deleteCount
            }
            : null,
        updatedLineIndex: startLineIdx
    };
}

/**
 * 논리적 offset에 해당하는 커서 anchor 계산
 */
function getSelectionAnchor(chunks, offset) {
    if (!chunks.length) {
        return {
            chunkIndex: 0,
            type: 'text',
            offset: 0
        };
    }

    let acc = 0;

    for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const handler = chunkRegistry.get(chunk.type);
        const len = handler.getLength(chunk);

        if (offset <= acc + len) {
            return {
                chunkIndex: i,
                type: chunk.type,
                offset: Math.max(0, Math.min(offset - acc, len))
            };
        }

        acc += len;
    }

    const lastIndex = chunks.length - 1;
    const lastChunk = chunks[lastIndex];

    return {
        chunkIndex: lastIndex,
        type: lastChunk.type,
        offset: chunkRegistry.get(lastChunk.type).getLength(lastChunk)
    };
}