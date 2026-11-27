import { describe, beforeEach, test } from "./utils/fixtures";
import { MaputnikDriver } from "./maputnik-driver";

describe("desktop extension panels", () => {
  const { given, when, get, then } = new MaputnikDriver();
  let stub: Awaited<ReturnType<typeof given.startDataPlaneStub>>;

  beforeEach(async () => {
    stub = await given.startDataPlaneStub();
  });

  test.afterEach(async () => {
    await stub?.close();
  });

  test("hides the extension entries outside the desktop host", async () => {
    await when.setStyle("layer");

    await then(get.elementByTestId("nav:extSources")).shouldNotExist();
    await then(get.elementByTestId("nav:extSprites")).shouldNotExist();
    await then(get.elementByTestId("nav:extFonts")).shouldNotExist();
  });

  for (const panel of [
    { key: "extSources", title: "Local Data Sources" },
    { key: "extSprites", title: "Sprite Debug" },
    { key: "extFonts", title: "Font Manager" },
  ]) {
    test(`connects ${panel.title} to the local data plane`, async () => {
      await when.visitWithDataPlane(stub.apiBase, stub.token);
      await when.openExtensionPanel(panel.key);

      await then(get.element(".maputnik-modal-header-title")).shouldHaveText(panel.title);
      await then(get.dataPlaneStatus()).shouldHaveText("Local data plane connected (v1.2.3, port 4321)");
    });
  }
});
