import { describe, expect, it } from "vitest";
import { createDefaultReactProject } from "./defaultReactProject.js";
import {
  buildFileTree,
  closeFile,
  createNode,
  deleteNode,
  openFile,
  renameNode,
  toggleFolder,
  updateFileContent,
  validateNodeName,
} from "./virtualFileSystem.js";

const cloneProject = () => structuredClone(createDefaultReactProject());

describe("virtual file-system validation", () => {
  it("rejects unsafe node names and invalid paths", () => {
    expect(validateNodeName("")).toEqual({ ok: false, code: "path" });
    expect(validateNodeName(".")).toEqual({ ok: false, code: "path" });
    expect(validateNodeName("..")).toEqual({ ok: false, code: "path" });
    expect(validateNodeName("folder/name")).toEqual({
      ok: false,
      code: "path",
    });
    expect(validateNodeName("folder\\name")).toEqual({
      ok: false,
      code: "path",
    });

    const project = cloneProject();
    expect(createNode(project, "", "New.jsx", "file")).toEqual({
      ok: false,
      code: "path",
    });
    expect(createNode(project, "src\\components", "New.jsx", "file")).toEqual({
      ok: false,
      code: "path",
    });
    expect(createNode(project, "src/.", "New.jsx", "file")).toEqual({
      ok: false,
      code: "path",
    });
    expect(createNode(project, "src/..", "New.jsx", "file")).toEqual({
      ok: false,
      code: "path",
    });
  });

  it("rejects duplicate siblings and unsupported file extensions", () => {
    const project = cloneProject();

    expect(createNode(project, "src", "App.jsx", "file")).toEqual({
      ok: false,
      code: "exists",
    });
    expect(createNode(project, "src", "README.md", "file")).toEqual({
      ok: false,
      code: "extension",
    });
  });

  it("does not allow renaming or deleting the src root", () => {
    const project = cloneProject();

    expect(renameNode(project, "src", "app")).toEqual({
      ok: false,
      code: "root",
    });
    expect(deleteNode(project, "src")).toEqual({
      ok: false,
      code: "root",
    });
  });
});

describe("virtual file-system mutations", () => {
  it("creates files and folders without mutating the project", () => {
    const project = cloneProject();
    const before = structuredClone(project);

    const folderResult = createNode(project, "src", "ui", "folder");
    expect(folderResult).toMatchObject({ ok: true });
    expect(folderResult.project.files["src/ui"]).toEqual({ type: "folder" });

    const fileResult = createNode(
      folderResult.project,
      "src/ui",
      "Panel.jsx",
      "file",
      "export default function Panel() { return null }",
    );
    expect(fileResult).toMatchObject({ ok: true });
    expect(fileResult.project.files["src/ui/Panel.jsx"]).toEqual({
      type: "file",
      content: "export default function Panel() { return null }",
    });
    expect(project).toEqual(before);
  });

  it("renames a subtree and remaps project paths without rewriting imports", () => {
    const project = cloneProject();
    const before = structuredClone(project);
    const source = project.files["src/App.jsx"].content;

    const result = renameNode(project, "src/components", "ui");

    expect(result).toMatchObject({ ok: true });
    expect(result.project.files["src/ui/Counter.jsx"]).toEqual(
      project.files["src/components/Counter.jsx"],
    );
    expect(result.project.activeFile).toBe("src/ui/Counter.jsx");
    expect(result.project.openFiles).toContain("src/ui/Counter.jsx");
    expect(result.project.expandedFolders).toContain("src/ui");
    expect(result.project.files["src/App.jsx"].content).toBe(source);
    expect(project).toEqual(before);

    const projectWithoutActiveFile = cloneProject();
    projectWithoutActiveFile.activeFile = null;
    expect(
      renameNode(projectWithoutActiveFile, "src/components", "ui"),
    ).toMatchObject({ ok: true, project: { activeFile: null } });
  });

  it("renames a top-level folder and remaps project paths", () => {
    const project = cloneProject();
    project.files.assets = { type: "folder" };
    project.files["assets/Logo.jsx"] = {
      type: "file",
      content: "export default function Logo() { return null }",
    };
    project.activeFile = "assets/Logo.jsx";
    project.openFiles = ["assets/Logo.jsx"];
    project.expandedFolders = ["assets"];

    const result = renameNode(project, "assets", "media");

    expect(result).toMatchObject({ ok: true });
    expect(Object.keys(result.project.files)).toContain("media");
    expect(result.project.files["media"]).toEqual({ type: "folder" });
    expect(result.project.files["media/Logo.jsx"]).toEqual(
      project.files["assets/Logo.jsx"],
    );
    expect(result.project.activeFile).toBe("media/Logo.jsx");
    expect(result.project.openFiles).toEqual(["media/Logo.jsx"]);
    expect(result.project.expandedFolders).toEqual(["media"]);
  });

  it("deletes a subtree and chooses the next supported active file", () => {
    const project = cloneProject();
    project.openFiles = [
      "src/components/Counter.jsx",
      "src/styles.css",
      "src/App.jsx",
    ];
    project.activeFile = "src/components/Counter.jsx";

    const result = deleteNode(project, "src/components");

    expect(result).toMatchObject({ ok: true });
    expect(result.project.files["src/components"]).toBeUndefined();
    expect(result.project.files["src/components/Counter.jsx"]).toBeUndefined();
    expect(result.project.activeFile).toBe("src/styles.css");
    expect(result.project.openFiles).toEqual(["src/styles.css", "src/App.jsx"]);
    expect(project.files["src/components/Counter.jsx"]).toBeDefined();
  });

  it("falls back to App and then any supported file when deleting the active subtree", () => {
    const withApp = cloneProject();
    withApp.openFiles = ["src/components/Counter.jsx"];
    withApp.activeFile = "src/components/Counter.jsx";
    const appResult = deleteNode(withApp, "src/components");
    expect(appResult.project.activeFile).toBe("src/App.jsx");
    expect(appResult.project.openFiles).toContain("src/App.jsx");

    const withoutApp = cloneProject();
    delete withoutApp.files["src/App.jsx"];
    withoutApp.openFiles = ["src/components/Counter.jsx"];
    withoutApp.activeFile = "src/components/Counter.jsx";
    const fileResult = deleteNode(withoutApp, "src/components");
    expect(fileResult.project.activeFile).toBe("src/main.jsx");
    expect(fileResult.project.openFiles).toContain("src/main.jsx");
  });

  it("opens, closes, toggles, and updates files immutably", () => {
    const project = cloneProject();
    const before = structuredClone(project);

    const opened = openFile(project, "src/styles.css");
    expect(opened).toMatchObject({ ok: true });
    expect(opened.project.activeFile).toBe("src/styles.css");
    expect(opened.project.openFiles).toEqual([
      "src/components/Counter.jsx",
      "src/App.jsx",
      "src/styles.css",
    ]);

    const closed = closeFile(opened.project, "src/styles.css");
    expect(closed).toMatchObject({ ok: true });
    expect(closed.project.activeFile).toBe("src/App.jsx");
    expect(closed.project.openFiles).toEqual([
      "src/components/Counter.jsx",
      "src/App.jsx",
    ]);

    const collapsed = toggleFolder(closed.project, "src/components");
    expect(collapsed.project.expandedFolders).not.toContain("src/components");
    const expanded = toggleFolder(collapsed.project, "src/components");
    expect(expanded.project.expandedFolders).toContain("src/components");

    const updated = updateFileContent(
      expanded.project,
      "src/App.jsx",
      "export default function App() { return null }",
    );
    expect(updated.project.files["src/App.jsx"].content).toBe(
      "export default function App() { return null }",
    );
    expect(project).toEqual(before);
  });
});

describe("buildFileTree", () => {
  it("builds a nested tree while retaining unsupported loaded files", () => {
    const files = {
      src: { type: "folder" },
      "src/App.jsx": { type: "file", content: "" },
      "src/assets": { type: "folder" },
      "src/assets/logo.txt": { type: "file", content: "logo" },
    };

    expect(buildFileTree(files)).toEqual([
      {
        name: "src",
        path: "src",
        type: "folder",
        children: [
          { name: "App.jsx", path: "src/App.jsx", type: "file" },
          {
            name: "assets",
            path: "src/assets",
            type: "folder",
            children: [
              { name: "logo.txt", path: "src/assets/logo.txt", type: "file" },
            ],
          },
        ],
      },
    ]);
  });
});
