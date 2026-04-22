/**
 * DevLink Sync Pro - Content Script
 * 负责在网页中提取和注入 LocalStorage 和 SessionStorage 数据
 */

(function() {
  'use strict';

  console.log('[DevLink] 内容脚本已加载 v2.0');

  // 监听来自 popup 的消息
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    
    // ==========================================
    // 操作 1: 提取字段数据
    // ==========================================
    if (request.action === 'EXTRACT_FIELDS') {
      try {
        const fields = request.fields || [];
        const extractedData = {};
        let foundCount = 0;

        console.log('[DevLink] 开始提取字段:', fields);

        fields.forEach(fieldName => {
          if (!fieldName) return;

          let value = null;
          let source = null;

          // 优先级 1: LocalStorage
          try {
            const lsValue = localStorage.getItem(fieldName);
            if (lsValue !== null) {
              value = lsValue;
              source = 'localStorage';
              foundCount++;
            }
          } catch (e) {
            console.warn(`[DevLink] 读取 localStorage[${fieldName}] 失败:`, e);
          }

          // 优先级 2: SessionStorage (仅当 LocalStorage 中没有时)
          if (value === null) {
            try {
              const ssValue = sessionStorage.getItem(fieldName);
              if (ssValue !== null) {
                value = ssValue;
                source = 'sessionStorage';
                foundCount++;
              }
            } catch (e) {
              console.warn(`[DevLink] 读取 sessionStorage[${fieldName}] 失败:`, e);
            }
          }

          extractedData[fieldName] = value;

          if (source) {
            console.log(`[DevLink] ✓ 字段 "${fieldName}" 从 ${source} 提取成功`);
          } else {
            console.log(`[DevLink] ✗ 字段 "${fieldName}" 未找到`);
          }
        });

        console.log(`[DevLink] 提取完成: ${foundCount}/${fields.length} 个字段有数据`);
        
        sendResponse({
          success: true,
          data: extractedData,
          foundCount: foundCount,
          totalCount: fields.length
        });

      } catch (error) {
        console.error('[DevLink] 提取数据时发生错误:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      }

      return true; // 保持消息通道开放
    }

    // ==========================================
    // 操作 2: 注入字段数据
    // ==========================================
    if (request.action === 'INJECT_FIELDS') {
      try {
        const dataToInject = request.data || {};
        let updatedCount = 0;
        let needsReload = false;

        console.log('[DevLink] 开始注入数据:', dataToInject);

        Object.entries(dataToInject).forEach(([fieldName, value]) => {
          if (!fieldName) return;

          // 情况 1: 源站没有数据 (值为 null)
          if (value === null || value === undefined) {
            let removed = false;

            // 清理 LocalStorage
            try {
              if (localStorage.getItem(fieldName) !== null) {
                localStorage.removeItem(fieldName);
                removed = true;
                console.log(`[DevLink] ✓ 清除 localStorage[${fieldName}]`);
              }
            } catch (e) {
              console.warn(`[DevLink] 清除 localStorage[${fieldName}] 失败:`, e);
            }

            // 清理 SessionStorage
            try {
              if (sessionStorage.getItem(fieldName) !== null) {
                sessionStorage.removeItem(fieldName);
                removed = true;
                console.log(`[DevLink] ✓ 清除 sessionStorage[${fieldName}]`);
              }
            } catch (e) {
              console.warn(`[DevLink] 清除 sessionStorage[${fieldName}] 失败:`, e);
            }

            if (removed) {
              updatedCount++;
              needsReload = true;
            }
          }
          // 情况 2: 源站有数据 - 双写到两个存储
          else {
            let updated = false;

            // 写入 LocalStorage
            try {
              const currentLsValue = localStorage.getItem(fieldName);
              if (currentLsValue !== value) {
                localStorage.setItem(fieldName, value);
                updated = true;
                console.log(`[DevLink] ✓ 写入 localStorage[${fieldName}]`);
              }
            } catch (e) {
              console.warn(`[DevLink] 写入 localStorage[${fieldName}] 失败:`, e);
            }

            // 写入 SessionStorage
            try {
              const currentSsValue = sessionStorage.getItem(fieldName);
              if (currentSsValue !== value) {
                sessionStorage.setItem(fieldName, value);
                updated = true;
                console.log(`[DevLink] ✓ 写入 sessionStorage[${fieldName}]`);
              }
            } catch (e) {
              console.warn(`[DevLink] 写入 sessionStorage[${fieldName}] 失败:`, e);
            }

            if (updated) {
              updatedCount++;
              needsReload = true;
            }
          }
        });

        console.log(`[DevLink] 注入完成: ${updatedCount} 个字段已更新`);

        // 如果有数据更新，刷新页面
        if (needsReload) {
          console.log('[DevLink] 检测到数据变更，准备刷新页面...');
          
          sendResponse({
            success: true,
            updatedCount: updatedCount,
            needsReload: true
          });

          // 延迟刷新，确保消息已发送
          setTimeout(() => {
            location.reload();
          }, 300);
        } else {
          console.log('[DevLink] 无需更新数据');
          sendResponse({
            success: true,
            updatedCount: 0,
            needsReload: false
          });
        }

      } catch (error) {
        console.error('[DevLink] 注入数据时发生错误:', error);
        sendResponse({
          success: false,
          error: error.message
        });
      }

      return true; // 保持消息通道开放
    }

    // 未知操作
    return false;
  });

})();
