import { chunkRegistry } from '../../../../chunk/chunkRegistry.js';
import { EditorLineModel } from '../../../../../model/editorLineModel.js';
import { cloneChunk, normalizeLineChunks } from '../../../../../utils/mergeUtils.js';

export function calculateInternalDeleteState(currentState, lineIndex, offset) {
    const currentLine = currentState[lineIndex];

    if (!currentLine) {
        return { type: 'noop', newState: currentState };
    }

    let targetIndex = -1;
    let acc = 0;

    for (let i = 0; i < currentLine.chunks.length; i++) {
        const handler = chunkRegistry.get(currentLine.chunks[i].type);
        const len = handler.getLength(currentLine.chunks[i]);

        if (offset > acc && offset <= acc + len) {
            targetIndex = i;
            break;
        }

        acc += len;
    }

    if (targetIndex === -1) {
        return { type: 'noop', newState: currentState };
    }

    const newChunks = [];
    let targetAnchor = null;
    let deleted = false;
    let currentAcc = 0;

    currentLine.chunks.forEach((chunk, i) => {
        const handler = chunkRegistry.get(chunk.type);

        if (i === targetIndex && !deleted) {
            if (handler.canSplit) {
                const cut = offset - currentAcc;
                const newText =
                    chunk.text.slice(0, cut - 1) +
                    chunk.text.slice(cut);

                if (newText.length > 0) {
                    newChunks.push(handler.create(newText, chunk.style));

                    targetAnchor = {
                        chunkIndex: i,
                        type: 'text',
                        offset: cut - 1
                    };
                } else {
                    targetAnchor = getFallbackAnchor(currentLine.chunks, i);
                }
            } else {
                targetAnchor = getFallbackAnchor(currentLine.chunks, i);
            }

            deleted = true;
        } else {
            newChunks.push(cloneChunk(chunk));
        }

        currentAcc += handler.getLength(chunk);
    });

    const nextState = [...currentState];

    nextState[lineIndex] = EditorLineModel(
        currentLine.align,
        normalizeLineChunks(newChunks)
    );

    return {
        type: 'internal-delete',
        newState: nextState,
        newPos: {
            lineIndex,
            anchor: targetAnchor
        },
        updatedLineIndex: lineIndex
    };
}

function getFallbackAnchor(chunks, i) {
    const prevIdx = Math.max(0, i - 1);
    const prevChunk = chunks[prevIdx];

    return {
        chunkIndex: prevIdx,
        type: i > 0 ? prevChunk.type : 'text',
        offset: i > 0
            ? chunkRegistry.get(prevChunk.type).getLength(prevChunk)
            : 0
    };
}