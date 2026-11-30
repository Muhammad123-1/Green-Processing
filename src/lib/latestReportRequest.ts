/** Only a response for the most recent selection may update the screen. */
export class LatestReportRequest {
  private version = 0
  private controller: AbortController | null = null

  begin() {
    this.controller?.abort()
    const version = ++this.version
    const controller = new AbortController()
    this.controller = controller
    return { signal: controller.signal, isCurrent: () => version === this.version && !controller.signal.aborted }
  }

  cancel() {
    this.controller?.abort()
    this.version++
  }
}
