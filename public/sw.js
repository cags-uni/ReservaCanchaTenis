// Service Worker for Tennis Court Reservation PWA
// Enables offline functionality and improved performance

const CACHE_NAME = 'cancha-tenis-v1';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/vite.svg'
];

// Background sync queue for offline reservations
const SYNC_QUEUE = 'reservation-sync-queue';
const DB_NAME = 'cancha-tenis-db';
const DB_VERSION = 1;

/**
 * Open IndexedDB for offline data storage
 */
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    
    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      
      // Store for pending reservation operations
      if (!db.objectStoreNames.contains('pendingOperations')) {
        db.createObjectStore('pendingOperations', { keyPath: 'id', autoIncrement: true });
      }
      
      // Store for cached API responses
      if (!db.objectStoreNames.contains('apiCache')) {
        db.createObjectStore('apiCache', { keyPath: 'url' });
      }
    };
  });
}

/**
 * Save operation to sync queue
 */
async function saveToQueue(operation) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pendingOperations'], 'readwrite');
    const store = transaction.objectStore('pendingOperations');
    const request = store.add(operation);
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get all pending operations from queue
 */
async function getPendingOperations() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pendingOperations'], 'readonly');
    const store = transaction.objectStore('pendingOperations');
    const request = store.getAll();
    
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Remove operation from queue
 */
async function removeFromQueue(id) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pendingOperations'], 'readwrite');
    const store = transaction.objectStore('pendingOperations');
    const request = store.delete(id);
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Clear all pending operations
 */
async function clearQueue() {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['pendingOperations'], 'readwrite');
    const store = transaction.objectStore('pendingOperations');
    const request = store.clear();
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Sync pending reservations when back online
 */
async function syncReservations() {
  console.log('[SW] Syncing reservations...');
  
  try {
    const operations = await getPendingOperations();
    
    if (operations.length === 0) {
      console.log('[SW] No pending operations to sync');
      return;
    }
    
    const results = [];
    
    for (const operation of operations) {
      try {
        const response = await fetch(operation.url, {
          method: operation.method,
          headers: {
            'Content-Type': 'application/json',
            ...operation.headers
          },
          body: operation.body ? JSON.stringify(operation.body) : undefined
        });
        
        if (response.ok) {
          await removeFromQueue(operation.id);
          results.push({ success: true, id: operation.id });
        } else {
          console.error('[SW] Sync failed for operation:', operation.id);
          results.push({ success: false, id: operation.id, error: response.statusText });
        }
      } catch (error) {
        console.error('[SW] Sync error for operation:', operation.id, error);
        results.push({ success: false, id: operation.id, error: error.message });
      }
    }
    
    // Notify clients about sync completion
    const clients = await self.clients.matchAll();
    clients.forEach(client => {
      client.postMessage({
        type: 'SYNC_COMPLETE',
        results
      });
    });
    
    console.log('[SW] Sync complete:', results);
  } catch (error) {
    console.error('[SW] Sync failed:', error);
  }
}

/**
 * Cache API response in IndexedDB
 */
async function cacheApiResponse(url, response, data) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['apiCache'], 'readwrite');
    const store = transaction.objectStore('apiCache');
    
    const request = store.put({
      url,
      data,
      timestamp: Date.now(),
      expiresAt: Date.now() + 5 * 60 * 1000 // 5 minutes cache
    });
    
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

/**
 * Get cached API response from IndexedDB
 */
async function getCachedApiResponse(url) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(['apiCache'], 'readonly');
    const store = transaction.objectStore('apiCache');
    const request = store.get(url);
    
    request.onsuccess = () => {
      const result = request.result;
      if (result && result.expiresAt > Date.now()) {
        resolve(result.data);
      } else {
        resolve(null);
      }
    };
    request.onerror = () => reject(request.error);
  });
}

// Install event - cache static assets
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker...');
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[SW] Caching static assets');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[SW] Static assets cached');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[SW] Cache error during install:', error);
      })
  );
});

// Activate event - clean old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => {
              console.log('[SW] Deleting old cache:', name);
              return caches.delete(name);
            })
        );
      })
      .then(async () => {
        // Clean up old IndexedDB caches
        try {
          const db = await openDB();
          const transaction = db.transaction(['apiCache'], 'readwrite');
          const store = transaction.objectStore('apiCache');
          const request = store.getAll();
          
          request.onsuccess = () => {
            const now = Date.now();
            const expired = request.result.filter(item => item.expiresAt < now);
            expired.forEach(item => store.delete(item.url));
          };
        } catch (error) {
          console.error('[SW] Error cleaning apiCache:', error);
        }
        
        console.log('[SW] Claiming clients');
        return self.clients.claim();
      })
  );
});

// Fetch event - cache-first strategy for static, network-first for API
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Skip non-GET requests from fetch handling (they need special handling)
  if (event.request.method !== 'GET') {
    // For POST/PUT/DELETE, queue for sync if offline
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          // Clone and cache successful responses
          if (response.ok) {
            const cloned = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, cloned);
            });
          }
          return response;
        })
        .catch(async (error) => {
          console.log('[SW] Network failed, queuing request:', event.request.url);
          
          // Save operation to sync queue for background sync
          const body = await event.request.clone().text();
          await saveToQueue({
            url: event.request.url,
            method: event.request.method,
            headers: Object.fromEntries(event.request.headers.entries()),
            body: body ? JSON.parse(body) : null,
            timestamp: Date.now()
          });
          
          // Register for background sync
          if ('sync' in self.registration) {
            await self.registration.sync.register('sync-reservations');
          }
          
          return new Response(
            JSON.stringify({
              offline: true,
              queued: true,
              message: 'Request queued for syncing when online'
            }),
            {
              status: 202,
              headers: { 'Content-Type': 'application/json' }
            }
          );
        })
    );
    return;
  }
  
  // API requests - network first, fallback to cache (IndexedDB cache for API)
  if (url.pathname.startsWith('/api/') || url.origin.includes('supabase')) {
    event.respondWith(
      fetch(event.request)
        .then(async (response) => {
          // Clone and cache successful responses
          if (response.ok) {
            const cloned = response.clone();
            const data = await cloned.json();
            
            // Cache in both cache storage and IndexedDB
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, cloned);
            });
            await cacheApiResponse(event.request.url, response, data);
          }
          return response;
        })
        .catch(async () => {
          // Try IndexedDB cache first
          const cachedData = await getCachedApiResponse(event.request.url);
          if (cachedData) {
            return new Response(JSON.stringify(cachedData), {
              headers: { 'Content-Type': 'application/json' }
            });
          }
          
          // Fall back to cache storage
          const cachedResponse = await caches.match(event.request);
          if (cachedResponse) {
            return cachedResponse;
          }
          
          // Return offline message for API
          return new Response(
            JSON.stringify({
              error: 'offline',
              message: 'You are offline. This request will be synced when online.'
            }),
            {
              status: 503,
              headers: { 'Content-Type': 'application/json' }
            }
          );
        })
    );
    return;
  }
  
  // Static assets - cache first, network second
  event.respondWith(
    caches.match(event.request)
      .then((cached) => {
        if (cached) {
          // Return cached response and update cache in background
          fetch(event.request)
            .then((response) => {
              if (response.ok) {
                caches.open(CACHE_NAME).then((cache) => {
                  cache.put(event.request, response.clone());
                });
              }
            })
            .catch(() => {});
          return cached;
        }
        
        // Not in cache, fetch from network
        return fetch(event.request)
          .then((response) => {
            // Cache new static assets
            if (response.ok) {
              const cloned = response.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, cloned);
              });
            }
            return response;
          })
          .catch(() => {
            // Return offline fallback for navigation requests
            if (event.request.mode === 'navigate') {
              return caches.match('/index.html');
            }
            return new Response('Offline', { status: 503 });
          });
      })
  );
});

// Background sync for offline reservations
self.addEventListener('sync', (event) => {
  console.log('[SW] Sync event triggered:', event.tag);
  
  if (event.tag === 'sync-reservations') {
    event.waitUntil(syncReservations());
  }
});

// Push notifications (for reservation confirmations)
self.addEventListener('push', (event) => {
  if (!event.data) return;
  
  const data = event.data.json();
  
  const options = {
    body: data.body,
    icon: '/icons/icon-192x192.svg',
    badge: '/icons/icon-72x72.svg',
    vibrate: [100, 50, 100],
    data: {
      url: data.url || '/'
    },
    actions: [
      { action: 'view', title: 'Ver' },
      { action: 'dismiss', title: 'Cerrar' }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Notification click handler
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  
  if (event.action === 'view') {
    event.waitUntil(
      self.clients.openWindow(event.notification.data.url)
    );
  }
});

// Message handler for manual sync trigger
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'TRIGGER_SYNC') {
    console.log('[SW] Manual sync triggered');
    syncReservations();
  }
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

console.log('[SW] Service Worker loaded');