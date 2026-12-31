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
