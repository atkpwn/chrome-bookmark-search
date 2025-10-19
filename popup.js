// --- Global State and Data Functions ---

let allBookmarks = [];
let selectedIndex = -1;

function initializeBookmarks() {
  chrome.bookmarks.getTree(function(tree) {
    if (!tree || !tree[0] || !tree[0].children) {
      console.error("Could not load bookmark tree.");
      return;
    }

    // Target the Bookmarks Bar (id "1" is standard for the Bookmarks Bar)
    const bookmarkBarNode = tree[0].children.find(node => node.title === "Bookmarks Bar" || node.id === "1");

    if (bookmarkBarNode) {
      // Start recursion from the children of the Bookmarks Bar folder.
      // Pass an EMPTY string for currentPath to exclude "Bookmarks Bar" from the path itself.
      extractBookmarks(bookmarkBarNode.children, "");
    }

    searchBookmarks("");
  });
}

/**
 * Recursively extracts flat list of bookmarks, including their full folder path.
 * The 'Bookmarks Bar' root name is explicitly excluded from the path here.
 * @param {object[]} bookmarkNodes - Array of bookmark tree nodes.
 * @param {string} currentPath - The path built up from parent folders (e.g., "Work/Projects").
 */
function extractBookmarks(bookmarkNodes, currentPath = "") {
  for (const node of bookmarkNodes) {
    // 1. Determine the full path to the current node
    // Join the current path with the node's title, using "/" as a separator only if currentPath exists.
    const nodePath = currentPath ? `${currentPath}/${node.title}` : node.title;

    if (node.url) {
      // 2. It's a bookmark (a leaf node).
      const parentPath = currentPath; // The currentPath is the path of its PARENT folders.

      allBookmarks.push({
        title: node.title,
        url: node.url,
        path: parentPath, // This path is now guaranteed NOT to start with "Bookmarks Bar"

        // **SEARCH STRING:** Includes Title, URL, and the sanitized Path
        searchString: `${node.title} ${node.url} ${parentPath}`.toLowerCase()
      });
    }

    if (node.children) {
      // 3. It's a folder (a non-leaf node), recurse deeper using the new path.
      extractBookmarks(node.children, nodePath);
    }
  }
}

function fuzzyMatch(query, text) {
  if (query.length === 0) return 1;
  let score = 0;
  let queryIndex = 0;
  for (let i = 0; i < text.length; i++) {
    if (queryIndex < query.length && text[i] === query[queryIndex]) {
      score += 1;
      queryIndex++;
    }
    // Simple fzf-like: Must match ALL characters in the query to be valid
  }
  return queryIndex === query.length ? score : 0;
}

function searchBookmarks(query) {
  const queryLower = query.toLowerCase();

  const results = allBookmarks
    .map(bookmark => ({
      bookmark: bookmark,
      score: fuzzyMatch(queryLower, bookmark.searchString)
    }))
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);

  renderResults(results.map(item => item.bookmark));
}

/**
 * Renders the search results, displaying Title followed by Path (if path exists).
 */
function renderResults(results) {
  const list = document.getElementById('resultsList');
  list.innerHTML = '';
  selectedIndex = -1;

  if (results.length === 0) {
    list.innerHTML = '<li>No matching bookmarks found.</li>';
    return;
  }

  results.forEach((bookmark, index) => {
    const li = document.createElement('li');
    li.dataset.url = bookmark.url;

    let pathDisplay = "";
    // Check if the path is NOT empty (meaning it's not a root-level item)
    if (bookmark.path && bookmark.path.length > 0) {
        // Path is wrapped in parentheses for cleaner post-title display
        pathDisplay = ` <span class="path-display">(${bookmark.path})</span>`;
    }

    // Display structure: [Title] (Path) [URL]
    li.innerHTML = `<span class="title">${bookmark.title}</span>${pathDisplay} <span class="url">${bookmark.url}</span>`;

    li.addEventListener('click', () => {
      openBookmark(bookmark.url);
    });

    list.appendChild(li);

    if (index === 0) {
      li.classList.add('selected');
      selectedIndex = 0;
    }
  });
}

function openBookmark(url) {
  chrome.tabs.create({ url: url });
  window.close();
}

// --- Event Listeners and Initialization ---

document.addEventListener('DOMContentLoaded', () => {
  const searchBox = document.getElementById('searchBox');
  const resultsList = document.getElementById('resultsList');

  initializeBookmarks();

  searchBox.addEventListener('input', (event) => {
    searchBookmarks(event.target.value);
  });

  searchBox.addEventListener('keydown', (event) => {
    const listItems = resultsList.querySelectorAll('li');
    if (listItems.length === 0) return;

    let handled = false;

    // Check for standard Emacs-style keybindings
    if (event.ctrlKey) {
      if (event.key === 'n' || event.key === 'N') { // Ctrl+N (Next)
        event.preventDefault();
        selectedIndex = Math.min(selectedIndex + 1, listItems.length - 1);
        handled = true;
      } else if (event.key === 'p' || event.key === 'P') { // Ctrl+P (Previous)
        event.preventDefault();
        selectedIndex = Math.max(selectedIndex - 1, 0);
        handled = true;
      }
    }

    // Check for Arrow Keys (keep them as an alternative)
    if (!handled) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          selectedIndex = Math.min(selectedIndex + 1, listItems.length - 1);
          handled = true;
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          selectedIndex = Math.max(selectedIndex - 1, 0);
          handled = true;
        }
    }

    // Handle Enter Key
    if (event.key === 'Enter') {
      event.preventDefault();
      const selectedItem = listItems[selectedIndex];
      if (selectedItem) {
        openBookmark(selectedItem.dataset.url);
      }
      return;
    }

    // If a navigation key was pressed, update the selection visualization
    if (handled) {
        listItems.forEach((li, index) => {
          li.classList.remove('selected');
          if (index === selectedIndex) {
            li.classList.add('selected');
            li.scrollIntoView({ block: "nearest" });
          }
        });
    } else {
        // If the user types a normal character, reset selection to the top result
        selectedIndex = 0;
    }
  });
});
