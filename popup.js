// --- Core Data Structures and Functions ---

let allBookmarks = [];

/**
 * Recursively extracts flat list of bookmarks (skipping folders).
 * @param {object[]} bookmarkNodes - Array of bookmark tree nodes.
 */
function extractBookmarks(bookmarkNodes) {
  for (const node of bookmarkNodes) {
    if (node.url) {
      allBookmarks.push({
        title: node.title,
        url: node.url,
        // Create a searchable text string (like the line fzf operates on)
        searchString: `${node.title} ${node.url}`.toLowerCase()
      });
    }
    if (node.children) {
      extractBookmarks(node.children);
    }
  }
}

/**
 * Basic fuzzy match implementation (score based on consecutive character matches).
 * NOTE: For a true fzf experience, you would use a dedicated library
 * like 'fuzzysort' or 'fuse.js'.
 * @param {string} query - The user's search query.
 * @param {string} text - The text to search within.
 * @returns {number} The match score (higher is better).
 */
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
  return queryIndex === query.length ? score : 0; // Must match all query chars
}

/**
 * Filters and sorts bookmarks based on the search query.
 * @param {string} query - The text to search for.
 */
function searchBookmarks(query) {
  const queryLower = query.toLowerCase();

  const results = allBookmarks
    .map(bookmark => ({
      bookmark: bookmark,
      score: fuzzyMatch(queryLower, bookmark.searchString)
    }))
    .filter(item => item.score > 0) // Only keep items that match
    .sort((a, b) => b.score - a.score) // Sort by highest score first
    .slice(0, 50); // Limit results to top 50

  renderResults(results.map(item => item.bookmark));
}

/**
 * Renders the search results to the popup list.
 * @param {object[]} results - Array of matched bookmark objects.
 */
function renderResults(results) {
  const list = document.getElementById('resultsList');
  list.innerHTML = ''; // Clear previous results

  if (results.length === 0) {
    list.innerHTML = '<li>No matching bookmarks found.</li>';
    return;
  }

  results.forEach(bookmark => {
    const li = document.createElement('li');
    li.innerHTML = `<span class="title">${bookmark.title}</span> <span class="url">${bookmark.url}</span>`;
    li.dataset.url = bookmark.url;

    // Click handler to open the URL
    li.addEventListener('click', () => {
      chrome.tabs.create({ url: bookmark.url });
      window.close(); // Close the popup after opening the tab
    });

    list.appendChild(li);
  });
}

// --- Initialization ---

document.addEventListener('DOMContentLoaded', () => {
  const searchBox = document.getElementById('searchBox');

  // 1. Fetch and process all bookmarks when the popup opens
  chrome.bookmarks.getTree(function(tree) {
    extractBookmarks(tree);
    searchBookmarks(""); // Show all bookmarks initially
  });

  // 2. Attach listener for real-time searching
  searchBox.addEventListener('input', (event) => {
    searchBookmarks(event.target.value);
  });

  // 3. Add keyboard navigation for fzf-like experience
  searchBox.addEventListener('keydown', (event) => {
    const listItems = document.querySelectorAll('#resultsList li');

    if (event.key === 'Enter' && listItems.length > 0) {
      // If Enter is pressed, open the first item
      listItems[0].click();
    }
    // You could add logic here for ArrowUp/ArrowDown for full navigation
    // (though fzf typically relies on score/ranking for its "best" result)
  });
});
