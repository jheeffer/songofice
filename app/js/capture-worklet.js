// AudioWorklet that forwards raw mono PCM to the main thread in fixed blocks.
// Replaces the prototype's deprecated ScriptProcessorNode. Analysis stays on
// the main thread (shared with file sources); 2048 samples is ~43 ms at 48 kHz.
class CaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.size = options?.processorOptions?.blockSize ?? 2048;
    this.buf = new Float32Array(this.size);
    this.n = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const len = input[0].length, chs = input.length;
      for (let i = 0; i < len; i++) {
        let v = 0;
        for (let c = 0; c < chs; c++) v += input[c][i];
        this.buf[this.n++] = v / chs;
        if (this.n === this.size) {
          this.port.postMessage(this.buf, [this.buf.buffer]);
          this.buf = new Float32Array(this.size);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("capture", CaptureProcessor);
