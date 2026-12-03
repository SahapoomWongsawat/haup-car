/** Single place to read the clock in server components (keeps render code easy to test/mock). */
export const nowMs = () => Date.now();
