// Background service worker for Mindmap Tab extension
chrome.runtime.onInstalled.addListener(() => {
  console.log('Mindmap Tab extension installed');
});

// Handle extension icon click - open new tab with mindmap app
chrome.action.onClicked.addListener(async () => {
  try {
    // Create new tab with the mindmap application
    const newTab = await chrome.tabs.create({
      url: chrome.runtime.getURL('app/index.html'),
      active: true,
    });

    console.log('Mindmap tab created:', newTab.id);
  } catch (error) {
    console.error('Error creating mindmap tab:', error);
  }
});

// Listen for messages from the mindmap app
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Message received in background:', request);

  switch (request.action) {
    case 'getMindmapData':
      // Get mindmap data from storage
      chrome.storage.local.get(['mindmapData'], result => {
        sendResponse({ data: result.mindmapData || {} });
      });
      return true; // Keep message channel open for async response

    case 'saveMindmapData':
      // Save mindmap data to storage
      chrome.storage.local.set({ mindmapData: request.data }, () => {
        sendResponse({ success: true });
      });
      return true;

    case 'exportMindmapData':
      // Handle export functionality if needed
      sendResponse({ success: true });
      return true;

    default:
      sendResponse({ error: 'Unknown action' });
  }
});
