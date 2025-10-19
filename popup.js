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

/**
 * Performs fuzzy matching, returning a score and the indices of matched characters.
 * @param {string} query - The user's search query (lowercase).
 * @param {string} text - The text to search within (lowercase).
 * @returns {object} An object containing the score and an array of matched indices.
 */
function fuzzyMatch(query, text) {
  if (query.length === 0) return { score: 1, indices: [] };

  let score = 0;
  let queryIndex = 0;
  let matchedIndices = [];

  for (let i = 0; i < text.length; i++) {
    if (queryIndex < query.length && text[i] === query[queryIndex]) {
      score += 1;
      matchedIndices.push(i); // Record the index of the matched character
      queryIndex++;
    }
  }

  // Must match ALL characters in the query to be valid.
  if (queryIndex === query.length) {
    return { score: score, indices: matchedIndices };
  } else {
    return { score: 0, indices: [] };
  }
}

function searchBookmarks(query) {
  const queryLower = query.toLowerCase();

  const results = allBookmarks
    .map(bookmark => {
      // Get both score and indices
      const matchData = fuzzyMatch(queryLower, bookmark.searchString);
      return {
        bookmark: bookmark,
        score: matchData.score,
        indices: matchData.indices // Store indices for rendering
      };
    })
    .filter(item => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 50);

  renderResults(results); // Pass the results array containing indices
}

/**
 * Renders the search results, displaying Title on one line, Path and URL on the next.
 */
function renderResults(results) {
  const list = document.getElementById('resultsList');
  list.innerHTML = '';
  selectedIndex = -1;

  if (results.length === 0) {
    list.innerHTML = '<li>No matching bookmarks found.</li>';
    return;
  }

  results.forEach((matchResult, index) => {
    const bookmark = matchResult.bookmark;
    const allIndices = matchResult.indices;
    const searchString = bookmark.searchString;

    const li = document.createElement('li');
    li.dataset.url = bookmark.url;

    // Function to apply <span> tags around matched characters (same as before)
    function highlightText(text, startIndex) {
        let highlightedHtml = '';
        for (let i = 0; i < text.length; i++) {
            const globalIndex = startIndex + i;
            if (allIndices.includes(globalIndex)) {
                highlightedHtml += `<span class="highlight-char">${text[i]}</span>`;
            } else {
                highlightedHtml += text[i];
            }
        }
        return highlightedHtml;
    }

    // --- Calculate Indices for Highlighting ---
    const titleStartIndex = searchString.indexOf(bookmark.title.toLowerCase());
    const urlStartIndex = searchString.indexOf(bookmark.url.toLowerCase());

    // 1. Highlight Title
    const titleHtml = highlightText(bookmark.title, titleStartIndex);

    // 2. Highlight URL
    const urlHtml = highlightText(bookmark.url, urlStartIndex);

    // 3. Highlight Path
    let pathHtml = '';
    let pathPrefix = '';
    if (bookmark.path && bookmark.path.length > 0) {
        // Path search starts after title, space, URL, and another space
        const pathSearchStartIndex = searchString.toLowerCase().indexOf(bookmark.path.toLowerCase());
        pathHtml = highlightText(bookmark.path, pathSearchStartIndex);
        pathPrefix = `<span class="path-display">${pathHtml}</span>`;
    }

    // --- NEW DISPLAY STRUCTURE ---
    // Line 1: Title
    // Line 2: Path (if exists) | URL
    li.innerHTML = `
      <span class="title">${titleHtml}</span>
      <br>
      <span class="path-line">${pathPrefix} <span class="url">${urlHtml}</span></span>
    `;
    // ----------------------------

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
