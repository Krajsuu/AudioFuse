class PcmProcessor extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = []; }
  process(inputs) {
    const channel = inputs[0][0];
    if (channel) {
      for (let i = 0; i < channel.length; i++) this.buffer.push(channel[i]);
      while (this.buffer.length >= 1600) {
        const chunk = this.buffer.splice(0, 1600);
        const pcm = new Int16Array(1600);
        for (let i = 0; i < 1600; i++) {
          pcm[i] = Math.max(-1, Math.min(1, chunk[i])) * 0x7fff;
        }
        this.port.postMessage(pcm.buffer, [pcm.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("pcm-processor", PcmProcessor);