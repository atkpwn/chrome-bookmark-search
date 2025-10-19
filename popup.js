// --- Global State and Data Functions ---

let allBookmarks = [];
let selectedIndex = -1;

/**
 * Finds the Bookmarks Bar node and extracts all its children recursively.
 */
function initializeBookmarks() {
  // Get the entire bookmark tree
  chrome.bookmarks.getTree(function(tree) {
    if (!tree || !tree[0] || !tree[0].children) {
      console.error("Could not load bookmark tree.");
      return;
    }

    // The Bookmarks Bar is typically the first child of the root node
    const bookmarkBarNode = tree[0].children.find(node => node.title === "Bookmarks Bar" || node.id === "1");

    if (bookmarkBarNode) {
      // Start recursion from the children of the Bookmarks Bar folder
      extractBookmarks(bookmarkBarNode.children, bookmarkBarNode.title);
    }

    searchBookmarks(""); // Initial call to display all items
  });
}

/**
 * Recursively extracts flat list of bookmarks, including their full folder path.
 * @param {object[]} bookmarkNodes - Array of bookmark tree nodes.
 * @param {string} currentPath - The path built up from parent folders.
 */
function extractBookmarks(bookmarkNodes, currentPath = "") {
  for (const node of bookmarkNodes) {
    // 1. Determine the full path to the current node
    const nodePath = currentPath ? `${currentPath}/${node.title}` : node.title;

    if (node.url) {
      // 2. It's a bookmark (a leaf node).
      const parentPath = currentPath; // The currentPath is the path of its PARENT folders.

      allBookmarks.push({
        title: node.title,
        url: node.url,
        path: parentPath,

        // COMBINE: Title, URL, and the folder Path for the searchable string
        searchString: `${node.title} ${node.url} ${parentPath}`.toLowerCase()
      });
    }

    if (node.children) {
      // 3. It's a folder (a non-leaf node), recurse deeper using the new path.
      extractBookmarks(node.children, nodePath);
    }
  }
}

/**
 * Basic fuzzy match (fzf-like scoring: higher is better).
 */
function fuzzyMatch(query, text) {
  if (query.length === 0) return 1;
  let score = 0;
  let queryIndex = 0;
  for (let i = 0; i < text.length; i++) {
    // Check for match and advance query index
    if (queryIndex < query.length && text[i] === query[queryIndex]) {
      score += 1;
      queryIndex++;
    }
  }
  // Must match ALL characters in the query to be valid
  return queryIndex === query.length ? score : 0;
}

/**
 * Filters and sorts bookmarks.
 */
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
 * Renders the search results and updates the selected index.
 */
/**
 * Renders the search results and updates the selected index.
 */
function renderResults(results) {
  const list = document.getElementById('resultsList');
  list.innerHTML = '';
  selectedIndex = -1; // Reset selection

  if (results.length === 0) {
    list.innerHTML = '<li>No matching bookmarks found.</li>';
    return;
  }

  results.forEach((bookmark, index) => {
    const li = document.createElement('li');
    li.dataset.url = bookmark.url;

    let pathDisplay = "";
    // Only display path if it's not the top-level "Bookmarks Bar"
    if (bookmark.path && bookmark.path !== "Bookmarks Bar") {
        // We'll wrap the path in parentheses for a cleaner look when displayed after the title
        pathDisplay = ` <span class="path-display">(${bookmark.path})</span>`;
    }

    // --- CHANGE IS HERE ---
    // The pathDisplay (now in parentheses) is placed after the title.
    li.innerHTML = `<span class="title">${bookmark.title}</span>${pathDisplay} <span class="url">${bookmark.url}</span>`;
    // ----------------------

    li.addEventListener('click', () => {
      openBookmark(bookmark.url);
    });

    list.appendChild(li);

    // Initial selection on the first element
    if (index === 0) {
      li.classList.add('selected');
      selectedIndex = 0;
    }
  });
}
/**
 * Opens the URL and closes the popup.
 */
function openBookmark(url) {
  chrome.tabs.create({ url: url });
  window.close();
}

// --- Event Listeners and Initialization ---

document.addEventListener('DOMContentLoaded', () => {
  const searchBox = document.getElementById('searchBox');
  const resultsList = document.getElementById('resultsList');

  // Load data
  initializeBookmarks();

  // Input listener for real-time searching
  searchBox.addEventListener('input', (event) => {
    searchBookmarks(event.target.value);
  });

  // Keyboard navigation for fzf experience
  searchBox.addEventListener('keydown', (event) => {
    const listItems = resultsList.querySelectorAll('li');
    if (listItems.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      selectedIndex = Math.min(selectedIndex + 1, listItems.length - 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      selectedIndex = Math.max(selectedIndex - 1, 0);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selectedItem = listItems[selectedIndex];
      if (selectedItem) {
        openBookmark(selectedItem.dataset.url);
      }
      return;
    } else {
      // If any other key is pressed, reset selection (fzf behavior)
      selectedIndex = 0;
    }

    // Update the visual selection
    listItems.forEach((li, index) => {
      li.classList.remove('selected');
      if (index === selectedIndex) {
        li.classList.add('selected');
        li.scrollIntoView({ block: "nearest" }); // Scroll to the selected item
      }
    });
  });
});
