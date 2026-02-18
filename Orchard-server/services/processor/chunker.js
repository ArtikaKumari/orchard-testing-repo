// services/processor/chunker.js
// Helpers to reshape orchestration chunk payloads for persistence

export function buildPictureMap(pictures = []) {
  const map = new Map();
  for (const picture of pictures) {
    if (!picture?.ref) continue;
    map.set(picture.ref, {
      ref: picture.ref,
      pageNumber: picture.page_number ?? picture.page ?? null,
      classification: picture.classification ?? null,
      description: picture.description ?? null,
      confidence: picture.confidence ?? null,
      image: picture.image ?? null,
      bbox: picture.bbox ?? null,
      meta: picture.meta ?? null
    });
  }
  return map;
}

export function reshapeChunks(chunks = [], picturesByRef = new Map()) {
  return chunks.map((chunk) => {
    const images = (chunk.pictures || []).map((pictureRef) => {
      const picture = picturesByRef.get(pictureRef.ref) || {};
      return {
        ref: pictureRef.ref,
        pageNumber: picture.pageNumber ?? pictureRef.page_number ?? null,
        classification: picture.classification ?? pictureRef.classification ?? null,
        description: picture.description ?? pictureRef.description ?? null,
        confidence: picture.confidence ?? pictureRef.confidence ?? null,
        image: picture.image ?? null,
        bbox: picture.bbox ?? null,
        meta: picture.meta ?? null
      };
    });

    return {
      index: chunk.index,
      text: chunk.text,
      provenance: chunk.provenance,
      images
    };
  });
}

export default {
  buildPictureMap,
  reshapeChunks
};