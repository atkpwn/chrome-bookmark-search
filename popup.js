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
      // Start recursion, passing an EMPTY string to exclude "Bookmarks Bar" from the path.
      extractBookmarks(bookmarkBarNode.children, "");
    }

    searchBookmarks("");
  });
}

function extractBookmarks(bookmarkNodes, currentPath = "") {
  for (const node of bookmarkNodes) {
    // Determine the full path to the current node
    const nodePath = currentPath ? `${currentPath}/${node.title}` : node.title;

    if (node.url) {
      // It's a bookmark. The currentPath is the path of its PARENT folders.
      const parentPath = currentPath;

      allBookmarks.push({
        title: node.title,
        url: node.url,
        path: parentPath,

        // SEARCH STRING: Includes Title, URL, and the Path
        searchString: `${node.title} ${node.url} ${parentPath}`.toLowerCase()
      });
    }

    if (node.children) {
      // It's a folder, recurse deeper using the new path.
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
 * Renders the search results.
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
    // Display path if it's not empty
    if (bookmark.path && bookmark.path.length > 0) {
        pathDisplay = ` <span class="path-display">(${bookmark.path})</span>`;
    }

    // Display structure: [Title] (Path) [URL]
    li.innerHTML = `<span class="title">${bookmark.title}</span>${pathDisplay} <span class="url">${bookmark.url}</span>`;

    li.addEventListener('click', () => {
      openBookmark(bookmark.url);
    });

    list.appendChild(li);

    // Initial highlight on the first element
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

    // --- Keybinding Logic (Ctrl+N/P and Arrows) ---
    if (event.ctrlKey) {
      if (event.key === 'n' || event.key === 'N') { // Ctrl+N (Next/Down)
        event.preventDefault();
        selectedIndex = Math.min(selectedIndex + 1, listItems.length - 1);
        handled = true;
      } else if (event.key === 'p' || event.key === 'P') { // Ctrl+P (Previous/Up)
        event.preventDefault();
        selectedIndex = Math.max(selectedIndex - 1, 0);
        handled = true;
      }
    }

    // Arrow Keys (Alternative)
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

    // --- Highlight Update Logic ---
    if (handled) {
        // Remove 'selected' class from all items
        listItems.forEach(li => li.classList.remove('selected'));

        // Apply 'selected' class to the new selected item
        const newSelectedItem = listItems[selectedIndex];
        if (newSelectedItem) {
            newSelectedItem.classList.add('selected');
            // Ensure the item is visible in the scrollable list
            newSelectedItem.scrollIntoView({ block: "nearest" });
        }
    } else {
        // If the user types a normal character, reset selection to the top result (index 0)
        selectedIndex = 0;
    }
  });
});
