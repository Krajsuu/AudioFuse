const SAMPLE_RATE = 16000;

export function createPlayout(){
    const ctx = new AudioContext({ sampleRate: SAMPLE_RATE});
    let nextTime = 0;

    function push(arrayBuffer){
        const int16 = new Int16Array(arrayBuffer);
        const float32 = new Float32Array(int16.length);
        for(let i = 0; i < int16.length; i++) float32[i] = int16[i] / 32768;

        const buffer = ctx.createBuffer(1, float32.length, SAMPLE_RATE);
        buffer.copyToChannel(float32, 0);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const when = Math.max(nextTime, ctx.currentTime + 0.05);
        source.start(when);
        nextTime = when + buffer.duration;
    }

    function finish(){
        const msLeft = Math.max(0, (nextTime - ctx.currentTime) * 1000) + 200;
        setTimeout(() => ctx.close(), msLeft);
    }

    return {push, finish};
}