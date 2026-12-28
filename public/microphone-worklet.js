/* global AudioWorkletProcessor, registerProcessor, sampleRate */
class MicrophoneCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.chunk = new ArrayBuffer(Math.round(sampleRate * 0.04) * 2);
    this.view = new DataView(this.chunk);
    this.offset = 0;
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;

    for (const value of channel) {
      const sample = Math.max(-1, Math.min(1, value));
      this.view.setInt16(this.offset, sample < 0 ? sample * 32768 : sample * 32767, true);
      this.offset += 2;
      if (this.offset === this.chunk.byteLength) {
        const bytes = this.chunk.byteLength;
        this.port.postMessage(this.chunk, [this.chunk]);
        this.chunk = new ArrayBuffer(bytes);
        this.view = new DataView(this.chunk);
        this.offset = 0;
      }
    }

    return true;
  }
}
registerProcessor("microphone-capture", MicrophoneCapture);
