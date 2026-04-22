// ==================== 全局变量 ====================
let editingGroupId = null;
let syncGroups = [];

// ==================== DOM 元素 ====================
const elements = {
  groupListContainer: document.getElementById('groupListContainer'),
  groupCount: document.getElementById('groupCount'),
  formTitle: document.getElementById('formTitle'),
  groupName: document.getElementById('groupName'),
  sourceUrl: document.getElementById('sourceUrl'),
  targetUrl: document.getElementById('targetUrl'),
  syncFields: document.getElementById('syncFields'),
  saveBtn: document.getElementById('saveBtn'),
  cancelBtn: document.getElementById('cancelBtn'),
  notification: document.getElementById('notification'),
  notificationIcon: document.getElementById('notificationIcon'),
  notificationText: document.getElementById('notificationText'),
  exportBtn: document.getElementById('exportBtn'),
  importBtn: document.getElementById('importBtn'),
  importFile: document.getElementById('importFile')
};

// ==================== 工具函数 ====================
function showNotification(message, type = 'success') {
  const icons = { success: '✅', error: '❌', warning: '⚠️' };
  elements.notificationIcon.textContent = icons[type] || icons.success;
  elements.notificationText.textContent = message;
  elements.notification.className = `notification ${type} show`;
  setTimeout(() => { elements.notification.classList.remove('show'); }, 3000);
}

function isUrlMatch(tabUrl, pattern) {
  if (!pattern || !tabUrl) return false;
  const normalize = (url) => url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\*/g, '').replace(/\/+$/, '').toLowerCase().trim();
  return normalize(tabUrl).includes(normalize(pattern));
}

function parseFields(fieldString) {
  if (!fieldString) return [];
  return fieldString.split(/[,、\n]/).map(f => f.trim()).filter(f => f.length > 0);
}

function generateId() {
  return `group_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// ==================== 数据持久化 ====================
function loadGroups() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['sync_groups'], (result) => {
      syncGroups = result.sync_groups || [];
      resolve(syncGroups);
    });
  });
}

function saveGroups() {
  return new Promise((resolve) => {
    chrome.storage.local.set({ sync_groups: syncGroups }, () => resolve());
  });
}

// ==================== 导入与导出功能 ====================
elements.exportBtn.addEventListener('click', () => {
  if (syncGroups.length === 0) {
    return showNotification('没有可以导出的分组配置', 'warning');
  }
  const dataStr = JSON.stringify(syncGroups, null, 2);
  const blob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DevLink_Config_${new Date().getTime()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showNotification('配置已成功导出', 'success');
});

elements.importBtn.addEventListener('click', () => {
  elements.importFile.click();
});

elements.importFile.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const importedData = JSON.parse(event.target.result);
      if (!Array.isArray(importedData)) throw new Error();
      
      let addCount = 0;
      importedData.forEach(group => {
        if (group.name && group.source && group.target) {
          group.id = generateId();
          syncGroups.push(group);
          addCount++;
        }
      });
      
      await saveGroups();
      renderGroupList();
      showNotification(`成功导入 ${addCount} 个分组配置`, 'success');
    } catch (err) {
      showNotification('导入失败：文件格式不正确', 'error');
    }
    elements.importFile.value = '';
  };
  reader.readAsText(file);
});

// ==================== UI 渲染 ====================
function renderGroupList() {
  elements.groupCount.textContent = syncGroups.length;
  elements.groupListContainer.innerHTML = '';
  if (syncGroups.length === 0) {
    elements.groupListContainer.innerHTML = `<div class="empty-state"><div class="empty-icon">📦</div><div class="empty-text">暂无同步分组</div></div>`;
    return;
  }
  syncGroups.forEach(group => {
    elements.groupListContainer.appendChild(createGroupCard(group));
  });
}

function createGroupCard(group) {
  const card = document.createElement('div');
  card.className = `group-item ${editingGroupId === group.id ? 'editing' : ''}`;
  card.dataset.groupId = group.id;

  const rawFields = group.syncFields || group.localFields || '';
  const fields = parseFields(rawFields);
  const fieldsHtml = fields.length > 0 ? fields.map(f => `<span class="field-tag">${f}</span>`).join('') : '<span class="field-tag">无字段</span>';

  const targetHtml = escapeHtml(group.target).replace(/\n/g, '<br>');

  card.innerHTML = `
    <div class="group-header">
      <div class="group-name">${escapeHtml(group.name)}</div>
    </div>
    <div class="group-urls">
      <div class="url-row"><span class="url-label">源:</span><span class="url-value">${escapeHtml(group.source)}</span></div>
      <div class="url-row"><span class="url-label">目标:</span><span class="url-value">${targetHtml}</span></div>
    </div>
    <div class="group-fields">${fieldsHtml}</div>
    <div class="group-actions">
      <button class="btn btn-edit" data-action="edit">✏️ 修改</button>
      <button class="btn btn-delete" data-action="delete">🗑️ 删除</button>
      <button class="btn btn-sync" data-action="sync">🚀 同步</button>
    </div>
  `;
  
  card.querySelector('[data-action="edit"]').addEventListener('click', () => editGroup(group.id));
  card.querySelector('[data-action="delete"]').addEventListener('click', () => deleteGroup(group.id));
  card.querySelector('[data-action="sync"]').addEventListener('click', (e) => syncGroup(group.id, e.currentTarget));
  
  return card;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text || '';
  return div.innerHTML;
}

// ==================== 表单操作 ====================
function resetForm() {
  editingGroupId = null;
  elements.formTitle.textContent = '添加同步分组';
  
  // 去掉默认值，保持输入框为空
  elements.groupName.value = '';
  elements.sourceUrl.value = '';
  elements.targetUrl.value = '';
  elements.syncFields.value = '';
  
  elements.saveBtn.textContent = '💾 保存分组';
  elements.cancelBtn.style.display = 'none';
  elements.saveBtn.style.gridColumn = '1 / -1';
}

function editGroup(groupId) {
  const group = syncGroups.find(g => g.id === groupId);
  if (!group) return;
  editingGroupId = groupId;
  elements.formTitle.textContent = '修改同步分组';
  elements.groupName.value = group.name || '';
  elements.sourceUrl.value = group.source || '';
  elements.targetUrl.value = group.target || '';
  elements.syncFields.value = group.syncFields || group.localFields || '';
  elements.saveBtn.textContent = '💾 保存修改';
  elements.cancelBtn.style.display = 'block';
  elements.saveBtn.style.gridColumn = 'auto';
  document.querySelector('.form-container').scrollIntoView({ behavior: 'smooth' });
  renderGroupList();
}

async function deleteGroup(groupId) {
  if (!confirm(`确定删除吗？`)) return;
  syncGroups = syncGroups.filter(g => g.id !== groupId);
  if (editingGroupId === groupId) resetForm();
  await saveGroups();
  renderGroupList();
}

async function saveGroup() {
  const formData = {
    name: elements.groupName.value.trim() || '未命名分组',
    source: elements.sourceUrl.value.trim(),
    target: elements.targetUrl.value.trim(),
    syncFields: elements.syncFields.value.trim()
  };
  if (!formData.source || !formData.target) return showNotification('网址不能为空', 'error');
  if (parseFields(formData.syncFields).length === 0) return showNotification('请输入同步字段', 'error');

  if (editingGroupId) {
    const index = syncGroups.findIndex(g => g.id === editingGroupId);
    if (index !== -1) syncGroups[index] = { ...syncGroups[index], ...formData };
  } else {
    syncGroups.push({ id: generateId(), ...formData });
  }
  await saveGroups();
  resetForm();
  renderGroupList();
  showNotification('保存成功', 'success');
}

// ==================== 终极静默双写 & 群发逻辑 ====================
async function syncGroup(groupId, buttonElement) {
  const group = syncGroups.find(g => g.id === groupId);
  if (!group) return;
  
  if (buttonElement.classList.contains('syncing')) return;

  const originalText = buttonElement.innerHTML;
  buttonElement.innerHTML = '<span class="loading">⏳</span> 注入中...';
  buttonElement.classList.add('syncing');

  try {
    const tabs = await chrome.tabs.query({});
    const safeTabs = tabs.filter(t => t.url && !t.url.startsWith('chrome://') && !t.url.startsWith('edge://') && !t.url.includes('chrome.google.com/webstore'));

    const sourceTabs = safeTabs.filter(tab => isUrlMatch(tab.url, group.source));
    if (sourceTabs.length === 0) throw new Error('没有找到可以提取的源网页！');
    const sourceTab = sourceTabs[0]; 

    const targetPatterns = group.target.split(/[\n,、]/).map(t => t.trim()).filter(t => t.length > 0);
    const targetTabs = safeTabs.filter(tab => {
        return targetPatterns.some(pattern => isUrlMatch(tab.url, pattern));
    });

    if (targetTabs.length === 0) throw new Error('没有找到任何目标网页标签页！');

    const fields = parseFields(group.syncFields || group.localFields || '');

    const extractResult = await chrome.scripting.executeScript({
      target: { tabId: sourceTab.id },
      func: (keys) => {
        const data = {};
        keys.forEach(k => {
          let val = null;
          try { val = window.localStorage.getItem(k); } catch(e){}
          if (val === null) {
              try { val = window.sessionStorage.getItem(k); } catch(e){}
          }
          data[k] = val;
        });
        return data;
      },
      args: [fields]
    });

    const extractedData = extractResult[0].result;

    const injectPromises = targetTabs.map(targetTab => {
        return chrome.scripting.executeScript({
          target: { tabId: targetTab.id },
          func: (data) => {
            let hasUpdate = false;
            Object.entries(data).forEach(([key, val]) => {
              if (val === null || val === undefined) {
                 try { window.localStorage.removeItem(key); } catch(e) {}
                 try { window.sessionStorage.removeItem(key); } catch(e) {}
                 hasUpdate = true;
              } else {
                 const strVal = String(val);
                 try { window.localStorage.setItem(key, strVal); } catch(e) {}
                 try { window.sessionStorage.setItem(key, strVal); } catch(e) {}
                 hasUpdate = true;
              }
            });
            if (hasUpdate) {
              setTimeout(() => { window.location.reload(); }, 200);
            }
          },
          args: [extractedData]
        });
    });

    await Promise.allSettled(injectPromises);

    showNotification(`✨ 成功同步到 ${targetTabs.length} 个目标网页！`, 'success');
    
    buttonElement.innerHTML = '✅ 成功';
    buttonElement.style.background = '#48bb78';
    setTimeout(() => { window.close(); }, 1000);

  } catch (error) {
    console.error(error);
    showNotification(error.message || '同步失败，请检查网址', 'error');
    buttonElement.innerHTML = originalText; 
  } finally {
    buttonElement.classList.remove('syncing');
  }
}

// ==================== 事件监听 & 初始化 ====================
elements.saveBtn.addEventListener('click', saveGroup);
elements.cancelBtn.addEventListener('click', () => { resetForm(); renderGroupList(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveGroup(); });

async function init() {
  await loadGroups();
  renderGroupList();
  resetForm(); 
}
init();