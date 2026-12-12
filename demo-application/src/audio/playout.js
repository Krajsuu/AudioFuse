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

export function createLivePlayout({ minDelay = 6, margin = 0.5 } = {}) {
    const ctx = new AudioContext();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    let offset = null;
    let delay = 0;
    let underruns = 0;
    let scheduledUntil = 0;

    function push(arrayBuffer, { start, end, latencyMs = 0, sampleRate = SAMPLE_RATE, channels = 1 }) {
        const int16 = new Int16Array(arrayBuffer);
        const frames = Math.floor(int16.length / channels);
        if (!frames) return null;
        const buffer = ctx.createBuffer(channels, frames, sampleRate);
        for (let ch = 0; ch < channels; ch++) {
            const data = buffer.getChannelData(ch);
            for (let i = 0; i < frames; i++) data[i] = int16[i * channels + ch] / 32768;
        }

        const now = ctx.currentTime;
        if (offset === null) {
            const lat = latencyMs / 1000;
            delay = Math.max(minDelay, end - start + lat + margin);
            offset = now - lat - end + delay;
        }
        let when = start + offset;
        if (when < now + 0.05) {
            const shift = now + 0.05 + margin - when;
            offset += shift;
            delay += shift;
            when += shift;
            underruns += 1;
        }
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(gain);
        source.start(when);
        scheduledUntil = Math.max(scheduledUntil, when + buffer.duration);
        return when;
    }

    return {
        push,
        streamTime: () => (offset === null ? null : ctx.currentTime - offset),
        buffered: () => Math.max(0, scheduledUntil - ctx.currentTime),
        stats: () => ({ delay, underruns }),
        setMuted: (muted) => { gain.gain.value = muted ? 0 : 1; },
        resume: () => ctx.resume(),
        close: () => ctx.close().catch(() => {}),
    };
}
