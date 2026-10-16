const SAMPLE_RATE = 16000;

function writeText(view, offset, text){
    for(let i = 0; i<text.length; i++){
        view.setUint8(offset + i, text.charCodeAt(i));
    }
}

export function pcmToWavBlob(chunks) {
    const dataLength = chunks.reduce((sum, c) => sum + c.byteLength, 0);
    const header = new DataView(new ArrayBuffer(44));

    writeText(header, 0, "RIFF");
    header.setUint32(4, 36 + dataLength, true);
    writeText(header, 8, "WAVE");
    writeText(header, 12, "fmt ")
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, SAMPLE_RATE, true);
    header.setUint32(28, SAMPLE_RATE * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    writeText(header, 36, "data");
    header.setUint32(40, dataLength, true);

    return new Blob([header, ...chunks], {type: "audio/wav"});
}