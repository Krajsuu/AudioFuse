export async function startMic(onChunk){
    const stream = await navigator.mediaDevices.getUserMedia({ audio : true});
    const ctx = new AudioContext({sampleRate : 16000});
    await ctx.audioWorklet.addModule("/pcm-processor.js");

    const source = ctx.createMediaStreamSource(stream);
    const node = new AudioWorkletNode(ctx, "pcm-processor");
    node.port.onmessage = (e) => onChunk(e.data);
    source.connect(node);
    node.connect(ctx.destination);

    return function stop(){
        node.port.onmessage = null;
        source.disconnect();
        node.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        ctx.close();
    };
}