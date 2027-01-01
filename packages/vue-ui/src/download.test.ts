// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadText } from "./download";

const originalCreate = URL.createObjectURL;
const originalRevoke = URL.revokeObjectURL;

function restoreUrlMethod(name: "createObjectURL" | "revokeObjectURL", original: unknown) {
  if (original) {
    Object.defineProperty(URL, name, { value: original, configurable: true, writable: true });
  } else {
    delete (URL as any)[name];
  }
}

describe("downloadText", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    restoreUrlMethod("createObjectURL", originalCreate);
    restoreUrlMethod("revokeObjectURL", originalRevoke);
  });

  it("创建 Blob 下载链接、立即触发点击，并异步释放 object URL", () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn((_blob: Blob) => "blob:download-test");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true, writable: true });
    let clickedDownload = "";
    let clickedHref = "";
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      clickedDownload = this.download;
      clickedHref = this.href;
    });

    downloadText("样式.json", "{\"version\":8}", "application/json");

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0] as Blob;
    expect(blob.type).toBe("application/json");
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(clickedDownload).toBe("样式.json");
    expect(clickedHref).toBe("blob:download-test");
    expect(document.querySelector("a[download='样式.json']")).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:download-test");
  });
});
