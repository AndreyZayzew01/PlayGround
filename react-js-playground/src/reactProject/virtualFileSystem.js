export const SUPPORTED_SOURCE_EXTENSIONS = new Set([".js", ".jsx", ".css"]);

const isRecord = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isValidPath = (path) =>
  typeof path === "string" &&
  path.length > 0 &&
  !path.includes("\\") &&
  path.split("/").every((segment) => validateNodeName(segment).ok);

const isProject = (project) => isRecord(project) && isRecord(project.files);

const getExtension = (name) => name.slice(name.lastIndexOf("."));

const isSupportedFile = (path, node) =>
  node?.type === "file" && SUPPORTED_SOURCE_EXTENSIONS.has(getExtension(path));

const isPathInSubtree = (path, rootPath) =>
  typeof path === "string" &&
  (path === rootPath || path.startsWith(`${rootPath}/`));

const parentPath = (path) => {
  const separatorIndex = path.lastIndexOf("/");
  return separatorIndex === -1 ? null : path.slice(0, separatorIndex);
};

const replacePathPrefix = (path, fromPath, toPath) =>
  isPathInSubtree(path, fromPath)
    ? `${toPath}${path.slice(fromPath.length)}`
    : path;

const invalidProject = () => ({ ok: false, code: "project" });

const success = (project, changes = {}) => ({
  ok: true,
  project: {
    ...project,
    ...changes,
    files: changes.files ?? { ...project.files },
    openFiles: changes.openFiles ?? [...project.openFiles],
    expandedFolders: changes.expandedFolders ?? [...project.expandedFolders],
  },
});

const validateProjectAndPath = (project, path) => {
  if (!isProject(project)) return invalidProject();
  if (!isValidPath(path)) return { ok: false, code: "path" };
  return null;
};

const validateExistingNode = (project, path, type) => {
  const validation = validateProjectAndPath(project, path);
  if (validation) return validation;

  const node = project.files[path];
  if (!node) return { ok: false, code: "missing" };
  if (type && node.type !== type) return { ok: false, code: "type" };
  return null;
};

export function validateNodeName(name) {
  if (
    typeof name !== "string" ||
    name.trim().length === 0 ||
    name === "." ||
    name === ".." ||
    name.includes("/") ||
    name.includes("\\")
  ) {
    return { ok: false, code: "path" };
  }

  return { ok: true };
}

export function createNode(project, parent, name, type, content = "") {
  const validation = validateProjectAndPath(project, parent);
  if (validation) return validation;

  const nameValidation = validateNodeName(name);
  if (!nameValidation.ok) return nameValidation;
  if (!["file", "folder"].includes(type)) return { ok: false, code: "type" };
  if (project.files[parent]?.type !== "folder")
    return { ok: false, code: "parent" };
  if (type === "file" && !SUPPORTED_SOURCE_EXTENSIONS.has(getExtension(name))) {
    return { ok: false, code: "extension" };
  }
  if (type === "file" && typeof content !== "string") {
    return { ok: false, code: "content" };
  }

  const path = `${parent}/${name}`;
  if (project.files[path]) return { ok: false, code: "exists" };

  return success(project, {
    files: {
      ...project.files,
      [path]: type === "folder" ? { type } : { type, content },
    },
  });
}

export function renameNode(project, path, name) {
  const validation = validateExistingNode(project, path);
  if (validation) return validation;
  if (path === "src") return { ok: false, code: "root" };

  const nameValidation = validateNodeName(name);
  if (!nameValidation.ok) return nameValidation;

  const parent = parentPath(path);
  const renamedPath = parent === null ? name : `${parent}/${name}`;
  if (renamedPath !== path && project.files[renamedPath]) {
    return { ok: false, code: "exists" };
  }

  const files = Object.fromEntries(
    Object.entries(project.files).map(([currentPath, node]) => [
      replacePathPrefix(currentPath, path, renamedPath),
      node,
    ]),
  );

  return success(project, {
    files,
    activeFile: replacePathPrefix(project.activeFile, path, renamedPath),
    openFiles: project.openFiles.map((openPath) =>
      replacePathPrefix(openPath, path, renamedPath),
    ),
    expandedFolders: project.expandedFolders.map((folderPath) =>
      replacePathPrefix(folderPath, path, renamedPath),
    ),
  });
}

export function deleteNode(project, path) {
  const validation = validateExistingNode(project, path);
  if (validation) return validation;
  if (path === "src") return { ok: false, code: "root" };

  const files = Object.fromEntries(
    Object.entries(project.files).filter(
      ([currentPath]) => !isPathInSubtree(currentPath, path),
    ),
  );
  const openFiles = project.openFiles.filter(
    (openPath) => !isPathInSubtree(openPath, path),
  );
  const expandedFolders = project.expandedFolders.filter(
    (folderPath) => !isPathInSubtree(folderPath, path),
  );
  let activeFile = project.activeFile;

  if (isPathInSubtree(activeFile, path)) {
    const activeIndex = project.openFiles.indexOf(project.activeFile);
    const laterOpenFiles = project.openFiles.slice(activeIndex + 1);
    const earlierOpenFiles = project.openFiles.slice(0, activeIndex).reverse();
    const nearestOpenFile = [...laterOpenFiles, ...earlierOpenFiles].find(
      (openPath) =>
        !isPathInSubtree(openPath, path) &&
        isSupportedFile(openPath, files[openPath]),
    );
    const appFile = isSupportedFile("src/App.jsx", files["src/App.jsx"])
      ? "src/App.jsx"
      : null;
    const anySupportedFile = Object.entries(files).find(([filePath, node]) =>
      isSupportedFile(filePath, node),
    )?.[0];

    activeFile = nearestOpenFile ?? appFile ?? anySupportedFile ?? null;
    if (activeFile && !openFiles.includes(activeFile)) {
      openFiles.push(activeFile);
    }
  }

  return success(project, { files, openFiles, expandedFolders, activeFile });
}

export function openFile(project, path) {
  const validation = validateExistingNode(project, path, "file");
  if (validation) return validation;

  const openFiles = project.openFiles.includes(path)
    ? [...project.openFiles]
    : [...project.openFiles, path];

  return success(project, { openFiles, activeFile: path });
}

export function closeFile(project, path) {
  const validation = validateExistingNode(project, path, "file");
  if (validation) return validation;

  const openFiles = project.openFiles.filter((openPath) => openPath !== path);
  const activeFile =
    project.activeFile === path
      ? (openFiles.at(-1) ?? null)
      : project.activeFile;

  return success(project, { openFiles, activeFile });
}

export function toggleFolder(project, path) {
  const validation = validateExistingNode(project, path, "folder");
  if (validation) return validation;

  const expandedFolders = project.expandedFolders.includes(path)
    ? project.expandedFolders.filter((folderPath) => folderPath !== path)
    : [...project.expandedFolders, path];

  return success(project, { expandedFolders });
}

export function updateFileContent(project, path, content) {
  const validation = validateExistingNode(project, path, "file");
  if (validation) return validation;
  if (typeof content !== "string") return { ok: false, code: "content" };

  return success(project, {
    files: {
      ...project.files,
      [path]: { ...project.files[path], content },
    },
  });
}

export function buildFileTree(files) {
  if (!isRecord(files)) return [];

  const nodes = new Map(
    Object.entries(files)
      .filter(([, node]) => node?.type === "file" || node?.type === "folder")
      .map(([path, node]) => [
        path,
        node.type === "folder"
          ? {
              name: path.slice(path.lastIndexOf("/") + 1),
              path,
              type: "folder",
              children: [],
            }
          : { name: path.slice(path.lastIndexOf("/") + 1), path, type: "file" },
      ]),
  );
  const roots = [];

  for (const [path, node] of nodes) {
    const parent = nodes.get(parentPath(path));
    if (parent?.type === "folder") {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}
