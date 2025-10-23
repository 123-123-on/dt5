// 全局变量
let currentListId = null;
let taskLists = [];
let tasks = [];
let userPreferences = {};
let currentEditingTaskId = null;
let showCompleted = true;
let moreMenuOpen = false;
let isAddingTask = false; // 防止重复添加任务的标志
let aiAssistantOpen = false; // AI助手面板状态

// AI助手拖动相关变量
let isDragging = false;
let dragOffset = { x: 0, y: 0 };
let aiButtonPosition = { x: 0, y: 0 }; // 存储按钮位置

// 日历周视图相关变量
let currentWeekStart = null;
let calendarViewMode = 'timeline'; // 'timeline' 或 'grid'
let weekTasks = [];
let draggedTask = null;
let calendarDropZone = null;

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', function() {
    initializeApp();
    initializeMobileFeatures();
});

// 初始化应用
async function initializeApp() {
    try {
        await loadTaskLists();
        await loadUserPreferences();
        await loadStats();
        setupEventListeners();
        renderSidebar();
        
        // 初始化AI助手拖动功能
        initializeAIDrag();
        
        // 默认显示"我的一天"列表
        const todayList = taskLists.find(list => list.name === '我的一天');
        if (todayList) {
            navigateToList(todayList.id);
        } else if (taskLists.length > 0) {
            navigateToList(taskLists[0].id);
        }
    } catch (error) {
        console.error('初始化失败:', error);
        showNotification('初始化失败，请刷新页面重试', 'error');
    }
}

// 设置事件监听器
function setupEventListeners() {
    // 搜索框
    const searchInput = document.getElementById('searchInput');
    searchInput.addEventListener('input', debounce(handleSearch, 300));
    searchInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            handleSearch();
        }
    });

    // 模态框外部点击关闭（右侧面板）
    const taskModal = document.getElementById('taskModal');
    taskModal.addEventListener('click', function(e) {
        if (e.target === taskModal || e.target.classList.contains('modal-backdrop')) {
            hideTaskModal();
        }
    });

    // 新建列表模态框外部点击关闭
    const newListModal = document.getElementById('newListModal');
    newListModal.addEventListener('click', function(e) {
        if (e.target === newListModal) {
            hideNewListModal();
        }
    });

    // 快速添加任务输入框
    const quickAddInput = document.getElementById('quickAddInput');
    quickAddInput.addEventListener('keypress', handleQuickAdd);
}

// 加载任务列表
async function loadTaskLists() {
    try {
        const response = await fetch('/api/task_lists');
        taskLists = await response.json();
    } catch (error) {
        console.error('加载任务列表失败:', error);
        throw error;
    }
}

// 加载用户偏好
async function loadUserPreferences() {
    try {
        const response = await fetch('/api/user_preferences');
        userPreferences = await response.json();
        showCompleted = userPreferences.show_completed;
        applyTheme(userPreferences.theme);
        updateShowCompletedIcon();
    } catch (error) {
        console.error('加载用户偏好失败:', error);
    }
}

// 加载统计信息
async function loadStats() {
    try {
        const response = await fetch('/api/stats');
        const stats = await response.json();
        renderStats(stats);
    } catch (error) {
        console.error('加载统计信息失败:', error);
        document.getElementById('statsInfo').innerHTML = `
            <div class="text-red-500 text-sm">
                <i class="fas fa-exclamation-triangle mr-1"></i>
                无法加载统计信息
            </div>
        `;
    }
}

// 渲染统计信息
function renderStats(stats) {
    const statsInfo = document.getElementById('statsInfo');
    statsInfo.innerHTML = `
        <div class="space-y-1">
            <div class="flex justify-between">
                <span>总任务:</span>
                <span class="font-medium">${stats.total_tasks}</span>
            </div>
            <div class="flex justify-between">
                <span>已完成:</span>
                <span class="font-medium text-green-600">${stats.completed_tasks}</span>
            </div>
            <div class="flex justify-between">
                <span>待完成:</span>
                <span class="font-medium text-orange-600">${stats.pending_tasks}</span>
            </div>
            <div class="flex justify-between">
                <span>完成率:</span>
                <span class="font-medium text-blue-600">${stats.completion_rate}%</span>
            </div>
        </div>
    `;
}

// 渲染侧边栏导航
function renderSidebar() {
    const sidebarNav = document.getElementById('sidebarNav');
    sidebarNav.innerHTML = '';

    taskLists.forEach(list => {
        const navItem = document.createElement('div');
        navItem.className = 'sidebar-item flex items-center space-x-3';
        navItem.dataset.listId = list.id;
        navItem.onclick = () => navigateToList(list.id);

        const completedCount = list.completed_tasks || 0;
        const totalCount = list.total_tasks || 0;
        const showBadge = completedCount > 0;

        navItem.innerHTML = `
            <span class="text-xl">${list.icon}</span>
            <div class="flex-1">
                <div class="font-medium">${list.name}</div>
                ${totalCount > 0 ? `<div class="text-xs text-gray-500">${completedCount}/${totalCount} 已完成</div>` : ''}
            </div>
            ${showBadge ? `<div class="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">${completedCount}</div>` : ''}
        `;

        sidebarNav.appendChild(navItem);
    });
}

// 更新任务列表统计（不重新加载整个列表）
function updateTaskListStats() {
    // 更新当前列表的统计
    const currentList = taskLists.find(list => list.id === currentListId);
    if (currentList) {
        const completedCount = tasks.filter(task => task.completed).length;
        const totalCount = tasks.length;
        currentList.completed_tasks = completedCount;
        currentList.total_tasks = totalCount;
        
        // 更新侧边栏中当前列表的显示
        const navItem = document.querySelector(`[data-list-id="${currentListId}"]`);
        if (navItem) {
            const completedElement = navItem.querySelector('.text-xs.text-gray-500');
            const badgeElement = navItem.querySelector('.bg-green-100');
            
            if (completedElement) {
                completedElement.textContent = totalCount > 0 ? `${completedCount}/${totalCount} 已完成` : '';
            }
            
            if (badgeElement) {
                if (completedCount > 0) {
                    badgeElement.textContent = completedCount;
                    badgeElement.classList.remove('hidden');
                } else {
                    badgeElement.classList.add('hidden');
                }
            }
        }
    }
}

// 导航到指定列表
async function navigateToList(listId) {
    if (currentListId === listId) return;

    currentListId = listId;
    updateSidebarActiveState(listId);
    
    try {
        await loadTasks(listId);
        showPage('tasksList');
        
        const list = taskLists.find(l => l.id === listId);
        if (list) {
            updatePageHeader(list.name, getListDescription(list.name));
        }
    } catch (error) {
        console.error('加载任务列表失败:', error);
        showNotification('加载任务失败', 'error');
    }
}

// 获取列表描述
function getListDescription(listName) {
    const descriptions = {
        '我的一天': '今日任务',
        '重要': '重要任务',
        '已计划': '已计划的任务',
        '任务': '所有任务',
        '购物': '购物清单',
        '工作': '工作任务',
        '个人': '个人事务'
    };
    return descriptions[listName] || '任务列表';
}

// 更新侧边栏活动状态
function updateSidebarActiveState(listId) {
    document.querySelectorAll('.sidebar-item').forEach(item => {
        item.classList.remove('active');
    });
    
    const activeItem = document.querySelector(`[data-list-id="${listId}"]`);
    if (activeItem) {
        activeItem.classList.add('active');
    }
}

// 加载任务列表
async function loadTasks(listId = null) {
    try {
        const url = listId ? `/api/tasks?list_id=${listId}&show_completed=${showCompleted}` : `/api/tasks?show_completed=${showCompleted}`;
        const response = await fetch(url);
        tasks = await response.json();
        renderTasks();
    } catch (error) {
        console.error('加载任务失败:', error);
        throw error;
    }
}

// 渲染任务列表
function renderTasks() {
    const tasksList = document.getElementById('tasksList');
    
    if (tasks.length === 0) {
        tasksList.innerHTML = `
            <div class="text-center py-12 slide-down">
                <i class="fas fa-clipboard-list text-4xl text-gray-300 mb-4"></i>
                <p class="text-gray-500">暂无任务</p>
                <p class="text-sm text-gray-400 mt-2">点击上方"+ 新建任务"按钮创建第一个任务</p>
            </div>
        `;
        return;
    }

    // 清空容器并添加滑动效果
    tasksList.innerHTML = '';
    tasksList.classList.add('slide-down');
    
    // 为每个任务项创建并添加渐进式动画
    tasks.forEach((task, index) => {
        const taskItem = createTaskItem(task);
        
        // 添加渐进式进入动画类
        taskItem.classList.add('task-item-enter');
        
        // 为前8个任务项添加延迟动画类
        if (index < 8) {
            taskItem.classList.add(`task-item-stagger-${index + 1}`);
        }
        
        tasksList.appendChild(taskItem);
    });
    
    // 动画完成后移除动画类
    setTimeout(() => {
        tasksList.classList.remove('slide-down');
        const taskItems = tasksList.querySelectorAll('.task-item');
        taskItems.forEach(item => {
            item.classList.remove('task-item-enter');
            // 移除所有延迟类
            for (let i = 1; i <= 8; i++) {
                item.classList.remove(`task-item-stagger-${i}`);
            }
        });
    }, 600);
}

// 创建任务项
function createTaskItem(task) {
    const taskItem = document.createElement('div');
    taskItem.className = `task-item relative ${task.completed ? 'completed' : ''}`;
    taskItem.dataset.taskId = task.id;

    const priorityClass = `priority-${task.priority}`;
    const dueDateText = task.due_date ? formatDate(task.due_date) : '';
    const isOverdue = task.due_date && new Date(task.due_date) < new Date() && !task.completed;

    taskItem.innerHTML = `
        <div class="priority-indicator ${priorityClass}"></div>
        <div class="flex items-start space-x-3">
            <div class="task-checkbox ${task.completed ? 'checked' : ''}" 
                 onclick="toggleTaskComplete(${task.id})"></div>
            <div class="flex-1 min-w-0">
                <div class="task-title">${task.title}</div>
                ${task.description ? `<div class="task-description">${task.description}</div>` : ''}
                <div class="task-meta">
                    ${dueDateText ? `
                        <div class="task-meta-item ${isOverdue ? 'overdue' : ''}">
                            <i class="fas fa-calendar-alt"></i>
                            <span>${dueDateText}</span>
                        </div>
                    ` : ''}
                    ${task.is_important ? `
                        <div class="task-meta-item important">
                            <i class="fas fa-star"></i>
                            <span>重要</span>
                        </div>
                    ` : ''}
                </div>
            </div>
            <div class="task-actions">
                <button class="important-star ${task.is_important ? 'fas' : 'far'} fa-star" 
                        onclick="toggleTaskImportant(${task.id})"></button>
                <button class="task-action-btn" onclick="editTask(${task.id})">
                    <i class="fas fa-edit"></i>
                </button>
                <button class="task-action-btn delete" onclick="deleteTask(${task.id})">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        </div>
    `;

    return taskItem;
}

// 格式化日期
function formatDate(dateString) {
    const date = new Date(dateString);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (date.toDateString() === today.toDateString()) {
        return '今天';
    } else if (date.toDateString() === tomorrow.toDateString()) {
        return '明天';
    } else {
        return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
    }
}

// 切换任务完成状态
async function toggleTaskComplete(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    try {
        const response = await fetch(`/api/tasks/${taskId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ completed: !task.completed })
        });

        if (response.ok) {
            await loadTasks(currentListId);
            await loadStats();
            updateTaskListStats(); // 更新侧边栏统计（不重新加载整个列表）
            showNotification(task.completed ? '任务已标记为未完成' : '任务已完成');
        } else {
            throw new Error('更新失败');
        }
    } catch (error) {
        console.error('更新任务状态失败:', error);
        showNotification('更新失败，请重试', 'error');
    }
}

// 切换任务重要性
async function toggleTaskImportant(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    try {
        const response = await fetch(`/api/tasks/${taskId}`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ is_important: !task.is_important })
        });

        if (response.ok) {
            await loadTasks(currentListId);
            showNotification(task.is_important ? '已取消重要标记' : '已标记为重要');
        } else {
            throw new Error('更新失败');
        }
    } catch (error) {
        console.error('更新任务重要性失败:', error);
        showNotification('更新失败，请重试', 'error');
    }
}

// 快速添加任务
function handleQuickAdd(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        addQuickTask();
    }
}

async function addQuickTask() {
    // 防止重复提交
    if (isAddingTask) {
        return;
    }

    const input = document.getElementById('quickAddInput');
    const title = input.value.trim();
    
    if (!title) return;

    // 设置防重复标志
    isAddingTask = true;

    try {
        const response = await fetch('/api/tasks', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                title: title,
                list_id: currentListId || userPreferences.default_list_id
            })
        });

        if (response.ok) {
            input.value = '';
            await loadTasks(currentListId);
            await loadStats();
            updateTaskListStats(); // 更新侧边栏统计
            showNotification('任务已添加');
        } else {
            throw new Error('创建失败');
        }
    } catch (error) {
        console.error('创建任务失败:', error);
        showNotification('创建失败，请重试', 'error');
    } finally {
        // 重置防重复标志
        isAddingTask = false;
    }
}

// 显示添加任务模态框
function showAddTaskModal() {
    currentEditingTaskId = null;
    document.getElementById('modalTitle').textContent = '新建任务';
    document.getElementById('taskForm').reset();
    loadTaskListOptions();
    showTaskModal();
}

// 编辑任务
async function editTask(taskId) {
    try {
        const response = await fetch(`/api/tasks/${taskId}`);
        const task = await response.json();
        
        currentEditingTaskId = taskId;
        document.getElementById('modalTitle').textContent = '编辑任务';
        document.getElementById('taskTitle').value = task.title;
        document.getElementById('taskDescription').value = task.description || '';
        document.getElementById('taskPriority').value = task.priority;
        document.getElementById('taskDueDate').value = task.due_date || '';
        document.getElementById('taskImportant').checked = task.is_important;
        
        loadTaskListOptions(task.list_id);
        showTaskModal();
    } catch (error) {
        console.error('加载任务详情失败:', error);
        showNotification('加载任务失败', 'error');
    }
}

// 加载任务列表选项
async function loadTaskListOptions(selectedId = null) {
    const select = document.getElementById('taskListId');
    select.innerHTML = '';
    
    taskLists.forEach(list => {
        const option = document.createElement('option');
        option.value = list.id;
        option.textContent = list.name;
        if (list.id === selectedId) {
            option.selected = true;
        }
        select.appendChild(option);
    });
}

// 显示任务模态框
function showTaskModal() {
    const modal = document.getElementById('taskModal');
    modal.classList.add('show');
    
    // 确保面板从右侧滑入
    const panel = modal.querySelector('.task-edit-panel');
    panel.style.transform = 'translateX(0)';
    panel.style.opacity = '1';
}

// 隐藏任务模态框
function hideTaskModal() {
    const modal = document.getElementById('taskModal');
    const panel = modal.querySelector('.task-edit-panel');
    
    // 先让面板滑出
    panel.style.transform = 'translateX(100%)';
    panel.style.opacity = '0';
    
    // 延迟隐藏模态框，让动画完成
    setTimeout(() => {
        modal.classList.remove('show');
        currentEditingTaskId = null;
    }, 300);
}

// 保存任务
async function saveTask(event) {
    event.preventDefault();
    
    const formData = {
        title: document.getElementById('taskTitle').value.trim(),
        description: document.getElementById('taskDescription').value.trim(),
        priority: document.getElementById('taskPriority').value,
        due_date: document.getElementById('taskDueDate').value,
        list_id: parseInt(document.getElementById('taskListId').value),
        is_important: document.getElementById('taskImportant').checked
    };

    if (!formData.title) {
        showNotification('任务标题不能为空', 'error');
        return;
    }

    try {
        const url = currentEditingTaskId ? `/api/tasks/${currentEditingTaskId}` : '/api/tasks';
        const method = currentEditingTaskId ? 'PUT' : 'POST';
        
        const response = await fetch(url, {
            method: method,
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(formData)
        });

        if (response.ok) {
            hideTaskModal();
            await loadTasks(currentListId);
            await loadStats();
            updateTaskListStats(); // 更新侧边栏统计
            showNotification(currentEditingTaskId ? '任务已更新' : '任务已创建');
        } else {
            throw new Error('保存失败');
        }
    } catch (error) {
        console.error('保存任务失败:', error);
        showNotification('保存失败，请重试', 'error');
    }
}

// 删除任务
async function deleteTask(taskId) {
    if (!confirm('确定要删除这个任务吗？')) {
        return;
    }

    try {
        const response = await fetch(`/api/tasks/${taskId}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            await loadTasks(currentListId);
            await loadStats();
            updateTaskListStats(); // 更新侧边栏统计
            showNotification('任务已删除');
        } else {
            throw new Error('删除失败');
        }
    } catch (error) {
        console.error('删除任务失败:', error);
        showNotification('删除失败，请重试', 'error');
    }
}

// 搜索处理
async function handleSearch() {
    const query = document.getElementById('searchInput').value.trim();
    
    if (!query) {
        showPage('tasksList');
        if (currentListId) {
            const list = taskLists.find(l => l.id === currentListId);
            if (list) {
                updatePageHeader(list.name, getListDescription(list.name));
            }
        }
        return;
    }

    try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
        const results = await response.json();
        renderSearchResults(results, query);
        showPage('searchResults');
        updatePageHeader('搜索结果', `搜索 "${query}" 的结果`);
    } catch (error) {
        console.error('搜索失败:', error);
        showNotification('搜索失败', 'error');
    }
}

// 渲染搜索结果
function renderSearchResults(results, query) {
    const searchResults = document.getElementById('searchResults');
    
    if (results.length === 0) {
        searchResults.innerHTML = `
            <div class="text-center py-12">
                <i class="fas fa-search text-4xl text-gray-300 mb-4"></i>
                <p class="text-gray-500">未找到与 "${query}" 相关的任务</p>
            </div>
        `;
        return;
    }

    searchResults.innerHTML = `
        <div class="mb-6">
            <p class="text-gray-600">找到 ${results.length} 个结果</p>
        </div>
    `;

    results.forEach(result => {
        const taskItem = createTaskItem(result);
        searchResults.appendChild(taskItem);
    });
}

// 切换显示已完成任务
async function toggleShowCompleted() {
    showCompleted = !showCompleted;
    
    try {
        const response = await fetch('/api/user_preferences', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ show_completed: showCompleted })
        });

        if (response.ok) {
            userPreferences.show_completed = showCompleted;
            updateShowCompletedIcon();
            await loadTasks(currentListId);
            showNotification(showCompleted ? '显示已完成任务' : '隐藏已完成任务');
        }
    } catch (error) {
        console.error('更新设置失败:', error);
        showNotification('更新设置失败', 'error');
    }
}

// 更新显示已完成任务图标
function updateShowCompletedIcon() {
    const icon = document.getElementById('showCompletedIcon');
    icon.className = showCompleted ? 'fas fa-eye-slash' : 'fas fa-eye';
}

// 主题切换
async function toggleTheme() {
    const newTheme = userPreferences.theme === 'light' ? 'dark' : 'light';
    
    try {
        const response = await fetch('/api/user_preferences', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ theme: newTheme })
        });

        if (response.ok) {
            userPreferences.theme = newTheme;
            applyTheme(newTheme);
            showNotification(`已切换到${newTheme === 'light' ? '浅色' : '深色'}主题`);
        }
    } catch (error) {
        console.error('切换主题失败:', error);
        showNotification('切换主题失败', 'error');
    }
}

// 应用主题
function applyTheme(theme) {
    const themeIcon = document.getElementById('themeIcon');
    
    if (theme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        themeIcon.className = 'fas fa-sun';
        // 更新Tailwind CSS的深色模式类
        document.documentElement.classList.add('dark');
    } else {
        document.documentElement.setAttribute('data-theme', 'light');
        themeIcon.className = 'fas fa-moon';
        // 移除Tailwind CSS的深色模式类
        document.documentElement.classList.remove('dark');
    }
}

// 显示页面
function showPage(pageId) {
    const pages = ['tasksList', 'searchResults', 'calendarWeekView'];
    pages.forEach(id => {
        const page = document.getElementById(id);
        if (id === pageId) {
            page.classList.remove('hidden');
        } else {
            page.classList.add('hidden');
        }
    });
}

// 更新页面标题
function updatePageHeader(title, subtitle) {
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = subtitle;
}

// 显示通知
function showNotification(message, type = 'success') {
    const notification = document.getElementById('notification');
    const notificationText = document.getElementById('notificationText');
    
    notificationText.textContent = message;
    
    // 设置背景颜色
    notification.className = `fixed bottom-4 right-4 px-6 py-3 rounded-lg shadow-lg fade-in`;
    
    switch (type) {
        case 'error':
            notification.classList.add('bg-red-500', 'text-white');
            break;
        case 'info':
            notification.classList.add('bg-blue-500', 'text-white');
            break;
        default:
            notification.classList.add('bg-green-500', 'text-white');
    }
    
    notification.classList.remove('hidden');
    
    // 3秒后自动隐藏
    setTimeout(() => {
        notification.classList.add('hidden');
    }, 3000);
}

// 防抖函数
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

// 新建列表相关功能
function showNewListModal() {
    const modal = document.getElementById('newListModal');
    document.getElementById('newListForm').reset();
    document.getElementById('newListIcon').value = '📋';
    
    // 重置图标选择状态
    document.querySelectorAll('.icon-option').forEach(btn => {
        btn.classList.remove('selected');
    });
    
    // 默认选中第一个图标
    const firstIcon = document.querySelector('.icon-option[data-icon="📋"]');
    if (firstIcon) {
        firstIcon.classList.add('selected');
    }
    
    // 显示模态框
    modal.classList.add('show');
    
    // 触发内容动画
    setTimeout(() => {
        const content = modal.querySelector('.modal-content');
        if (content) {
            content.style.transform = 'scale(1) translateY(0)';
            content.style.opacity = '1';
        }
    }, 50);
}

function hideNewListModal() {
    const modal = document.getElementById('newListModal');
    const content = modal.querySelector('.modal-content');
    
    // 先隐藏内容
    if (content) {
        content.style.transform = 'scale(0.9) translateY(20px)';
        content.style.opacity = '0';
    }
    
    // 延迟隐藏模态框
    setTimeout(() => {
        modal.classList.remove('show');
    }, 300);
}

function selectIcon(icon) {
    // 更新隐藏字段的值
    document.getElementById('newListIcon').value = icon;
    
    // 更新选中状态
    document.querySelectorAll('.icon-option').forEach(btn => {
        btn.classList.remove('selected');
    });
    
    const selectedBtn = document.querySelector(`.icon-option[data-icon="${icon}"]`);
    if (selectedBtn) {
        selectedBtn.classList.add('selected');
    }
}

async function saveNewList(event) {
    event.preventDefault();
    
    const listName = document.getElementById('newListName').value.trim();
    const listIcon = document.getElementById('newListIcon').value;
    
    if (!listName) {
        showNotification('列表名称不能为空', 'error');
        return;
    }
    
    try {
        const response = await fetch('/api/task_lists', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                name: listName,
                icon: listIcon
            })
        });
        
        if (response.ok) {
            hideNewListModal();
            await loadTaskLists();
            renderSidebar();
            await loadStats();
            showNotification('列表创建成功');
            
            // 自动导航到新创建的列表
            const newList = taskLists.find(list => list.name === listName && list.icon === listIcon);
            if (newList) {
                navigateToList(newList.id);
            }
        } else {
            const errorData = await response.json();
            throw new Error(errorData.error || '创建失败');
        }
    } catch (error) {
        console.error('创建列表失败:', error);
        showNotification('创建列表失败: ' + error.message, 'error');
    }
}

// 切换更多菜单
function toggleMoreMenu() {
    const moreMenu = document.getElementById('moreMenu');
    const moreBtn = document.getElementById('moreBtn');
    
    moreMenuOpen = !moreMenuOpen;
    
    if (moreMenuOpen) {
        moreMenu.classList.add('show');
        moreBtn.style.background = 'var(--windows-blue)';
        moreBtn.style.color = 'white';
    } else {
        moreMenu.classList.remove('show');
        moreBtn.style.background = 'var(--windows-surface)';
        moreBtn.style.color = 'var(--windows-text)';
    }
}

// 处理更多菜单操作
function handleMoreAction(action) {
    toggleMoreMenu(); // 关闭菜单
    
    switch (action) {
        case 'calendar_week':
            showCalendarWeekView();
            break;
        case 'import':
            showNotification('导入任务功能开发中...', 'info');
            break;
        case 'export':
            showNotification('导出任务功能开发中...', 'info');
            break;
        case 'settings':
            showNotification('设置功能开发中...', 'info');
            break;
        case 'about':
            showNotification('Microsoft To Do 克隆版本 v1.0', 'info');
            break;
        default:
            showNotification('功能开发中...', 'info');
    }
}

// 点击外部关闭更多菜单
document.addEventListener('click', function(event) {
    const moreBtn = document.getElementById('moreBtn');
    const moreMenu = document.getElementById('moreMenu');
    const actionButtonsContainer = document.getElementById('actionButtonsContainer');
    
    // 如果点击的不是更多按钮或菜单内部，且不在按钮容器内，则关闭菜单
    if (moreMenuOpen && 
        !moreBtn.contains(event.target) && 
        !moreMenu.contains(event.target) &&
        !actionButtonsContainer.contains(event.target)) {
        toggleMoreMenu();
    }
});

// 防止菜单内部点击事件冒泡
document.getElementById('moreMenu').addEventListener('click', function(event) {
    event.stopPropagation();
});

// AI助手相关功能
function toggleAIAssistant() {
    const panel = document.getElementById('aiAssistantPanel');
    const btn = document.getElementById('aiAssistantBtn');
    
    aiAssistantOpen = !aiAssistantOpen;
    
    if (aiAssistantOpen) {
        panel.classList.add('show');
        btn.style.transform = 'scale(0.95)';
        
        // 聚焦到输入框
        setTimeout(() => {
            document.getElementById('aiInput').focus();
        }, 300);
        
        // 添加欢迎消息（如果还没有消息）
        const messagesContainer = document.getElementById('aiChatMessages');
        if (messagesContainer.children.length === 0) {
            addAIMessage('你好！我是你的AI助手 👋', 'assistant');
            addAIMessage('我可以帮助你管理任务，比如：', 'assistant');
            addAIMessage('• 创建新任务\n• 查找特定任务\n• 管理任务优先级\n• 提供任务建议', 'assistant');
            addAIMessage('有什么可以帮助你的吗？', 'assistant');
        }
    } else {
        panel.classList.remove('show');
        btn.style.transform = 'scale(1)';
    }
}

function handleAIInput(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        sendAIMessage();
    }
}

async function sendAIMessage() {
    const input = document.getElementById('aiInput');
    const message = input.value.trim();
    
    if (!message) return;
    
    // 添加用户消息
    addAIMessage(message, 'user');
    input.value = '';
    
    // 显示AI正在思考
    showAITyping();
    
    try {
        // 调用后端AI接口
        const response = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                message: message
            })
        });
        
        const data = await response.json();
        
        hideAITyping();
        
        if (data.response) {
            addAIMessage(data.response, 'assistant');
            
            // 显示回复来源标识
            if (data.source === 'ai') {
                // AI回复，可以添加特殊标识
                console.log('AI回复来源: 真实AI');
            } else if (data.source === 'local_fallback') {
                // 降级到本地回复
                console.log('AI回复来源: 本地降级');
            } else {
                // 本地回复
                console.log('AI回复来源: 本地规则');
            }
        } else {
            addAIMessage('抱歉，我无法处理你的请求。请稍后再试。', 'assistant');
        }
    } catch (error) {
        console.error('AI聊天错误:', error);
        hideAITyping();
        
        // 降级到本地回复
        const response = generateAIResponse(message);
        addAIMessage(response, 'assistant');
    }
}

function addAIMessage(message, sender) {
    const messagesContainer = document.getElementById('aiChatMessages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `ai-message ai-message-${sender} ai-message-enter`;
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar-small';
    if (sender === 'assistant') {
        avatar.innerHTML = '<i class="fas fa-robot"></i>';
    } else {
        avatar.innerHTML = '<i class="fas fa-user"></i>';
    }
    
    const content = document.createElement('div');
    content.className = 'ai-message-content';
    
    // 处理多行消息
    const lines = message.split('\n');
    if (lines.length > 1) {
        lines.forEach((line, index) => {
            if (line.startsWith('• ')) {
                const ul = document.createElement('ul');
                ul.className = 'ai-suggestions';
                const li = document.createElement('li');
                li.textContent = line.substring(2);
                ul.appendChild(li);
                content.appendChild(ul);
            } else {
                const p = document.createElement('p');
                p.textContent = line;
                if (index > 0) p.style.marginTop = '8px';
                content.appendChild(p);
            }
        });
    } else {
        const p = document.createElement('p');
        p.textContent = message;
        content.appendChild(p);
    }
    
    messageDiv.appendChild(avatar);
    messageDiv.appendChild(content);
    messagesContainer.appendChild(messageDiv);
    
    // 滚动到底部
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    // 移除动画类
    setTimeout(() => {
        messageDiv.classList.remove('ai-message-enter');
    }, 300);
}

function showAITyping() {
    const messagesContainer = document.getElementById('aiChatMessages');
    const typingDiv = document.createElement('div');
    typingDiv.id = 'aiTypingIndicator';
    typingDiv.className = 'ai-message ai-message-assistant ai-message-enter';
    
    const avatar = document.createElement('div');
    avatar.className = 'ai-avatar-small';
    avatar.innerHTML = '<i class="fas fa-robot"></i>';
    
    const content = document.createElement('div');
    content.className = 'ai-message-content';
    content.innerHTML = '<span class="ai-typing">正在思考</span>';
    
    typingDiv.appendChild(avatar);
    typingDiv.appendChild(content);
    messagesContainer.appendChild(typingDiv);
    
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
    
    setTimeout(() => {
        typingDiv.classList.remove('ai-message-enter');
    }, 300);
}

function hideAITyping() {
    const typingIndicator = document.getElementById('aiTypingIndicator');
    if (typingIndicator) {
        typingIndicator.remove();
    }
}

function generateAIResponse(userMessage) {
    const lowerMessage = userMessage.toLowerCase();
    
    // 创建任务相关
    if (lowerMessage.includes('创建') || lowerMessage.includes('新建') || lowerMessage.includes('添加')) {
        return '好的！我来帮你创建一个任务。📝\n\n请告诉我任务的标题，我还可以帮你设置优先级和截止日期。你也可以直接在上方输入框快速添加任务哦！';
    }
    
    // 查找任务相关
    if (lowerMessage.includes('查找') || lowerMessage.includes('搜索') || lowerMessage.includes('找')) {
        return '我可以帮你查找任务！🔍\n\n你可以使用顶部的搜索框，输入关键词来查找任务。我也可以帮你按优先级、截止日期等条件筛选任务。';
    }
    
    // 任务总结相关
    if (lowerMessage.includes('总结') || lowerMessage.includes('统计') || lowerMessage.includes('报告')) {
        return '让我为你生成任务总结！📊\n\n根据当前数据：\n• 总任务数：' + tasks.length + '\n• 已完成：' + tasks.filter(t => t.completed).length + '\n• 待完成：' + tasks.filter(t => !t.completed).length + '\n\n你的任务完成率很不错，继续加油！💪';
    }
    
    // 优先级相关
    if (lowerMessage.includes('优先级') || lowerMessage.includes('重要')) {
        return '关于任务优先级，我建议：\n\n🔴 高优先级：紧急且重要的任务\n🟡 中优先级：重要但不紧急的任务\n🟢 低优先级：可以稍后处理的任务\n\n你可以为任务设置星标来标记重要任务！⭐';
    }
    
    // 时间管理相关
    if (lowerMessage.includes('时间') || lowerMessage.includes('计划') || lowerMessage.includes('安排')) {
        return '时间管理小贴士：⏰\n\n• 使用"我的一天"列表来规划今日任务\n• 为重要任务设置截止日期\n• 定期回顾和调整任务优先级\n• 记住：完成比完美更重要！\n\n需要我帮你制定计划吗？';
    }
    
    // 问候相关
    if (lowerMessage.includes('你好') || lowerMessage.includes('嗨') || lowerMessage.includes('早上好') || lowerMessage.includes('晚上好')) {
        const hour = new Date().getHours();
        let greeting = '你好';
        if (hour < 12) greeting = '早上好';
        else if (hour < 18) greeting = '下午好';
        else greeting = '晚上好';
        
        return greeting + '！今天有什么任务计划吗？🌟\n\n我可以帮你：\n• 创建今天的任务清单\n• 查看重要的待办事项\n• 分析你的任务完成情况\n\n让我们一起高效地完成今天的任务吧！';
    }
    
    // 帮助相关
    if (lowerMessage.includes('帮助') || lowerMessage.includes('怎么用') || lowerMessage.includes('功能')) {
        return '我来为你介绍主要功能：🚀\n\n📋 **任务管理**\n• 创建、编辑、删除任务\n• 设置优先级和截止日期\n• 标记重要任务\n\n🔍 **搜索和筛选**\n• 按关键词搜索任务\n• 按列表分类查看\n• 显示/隐藏已完成任务\n\n📊 **统计分析**\n• 查看任务完成率\n• 各列表任务统计\n• 进度追踪\n\n还有什么想了解的吗？';
    }
    
    // 默认回复
    const defaultResponses = [
        '这是个好问题！让我想想... 🤔\n\n我建议你可以尝试使用搜索功能查找相关任务，或者创建一个新的任务列表来更好地组织你的工作。需要我演示具体操作吗？',
        '我理解你的需求！💡\n\n你可以通过快捷按钮快速创建任务，或者在输入框中直接输入任务标题。我会帮你管理好所有的待办事项。',
        '很好的想法！✨\n\n记住要合理分配任务优先级，重要的任务要优先完成。如果你需要任何帮助，随时都可以问我！',
        '我在这里帮助你！🤝\n\n无论是创建任务、查找信息还是制定计划，我都能提供支持。告诉我你具体需要什么帮助吧！'
    ];
    
    return defaultResponses[Math.floor(Math.random() * defaultResponses.length)];
}

function handleQuickAction(action) {
    switch (action) {
        case 'create':
            addAIMessage('我想创建一个新任务', 'user');
            showAITyping();
            setTimeout(() => {
                hideAITyping();
                addAIMessage('好的！我来帮你创建任务。📝\n\n请在上方输入框中输入任务标题，按回车即可快速创建。你也可以点击新建任务按钮来设置更多详细信息。', 'assistant');
                
                // 聚焦到快速输入框
                setTimeout(() => {
                    document.getElementById('quickAddInput').focus();
                }, 500);
            }, 1000);
            break;
            
        case 'find':
            addAIMessage('帮我查找任务', 'user');
            showAITyping();
            setTimeout(() => {
                hideAITyping();
                addAIMessage('我来帮你查找任务！🔍\n\n请使用顶部的搜索框，输入关键词来查找你需要的任务。你可以搜索任务标题或描述内容。', 'assistant');
                
                // 聚焦到搜索框
                setTimeout(() => {
                    document.getElementById('searchInput').focus();
                }, 500);
            }, 1000);
            break;
            
        case 'summary':
            addAIMessage('显示任务总结', 'user');
            showAITyping();
            setTimeout(() => {
                hideAITyping();
                const totalTasks = tasks.length;
                const completedTasks = tasks.filter(t => t.completed).length;
                const pendingTasks = totalTasks - completedTasks;
                const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
                
                let summary = `📊 **任务总结报告**\n\n`;
                summary += `• **总任务数**: ${totalTasks}\n`;
                summary += `• **已完成**: ${completedTasks}\n`;
                summary += `• **待完成**: ${pendingTasks}\n`;
                summary += `• **完成率**: ${completionRate}%\n\n`;
                
                if (pendingTasks > 0) {
                    const importantTasks = tasks.filter(t => !t.completed && t.is_important).length;
                    if (importantTasks > 0) {
                        summary += `⭐ **重要待办**: ${importantTasks} 个任务\n\n`;
                    }
                    
                    const todayTasks = tasks.filter(t => !t.completed && t.due_date === new Date().toISOString().split('T')[0]).length;
                    if (todayTasks > 0) {
                        summary += `📅 **今日到期**: ${todayTasks} 个任务\n\n`;
                    }
                }
                
                if (completionRate >= 80) {
                    summary += `🎉 **太棒了！** 你的任务完成率很高，继续保持！`;
                } else if (completionRate >= 60) {
                    summary += `💪 **不错！** 继续努力，你可以做得更好！`;
                } else {
                    summary += `🚀 **加油！** 专注于重要任务，一步一个脚印来提高完成率。`;
                }
                
                addAIMessage(summary, 'assistant');
            }, 1000);
            break;
    }
}

// 点击外部关闭AI助手
document.addEventListener('click', function(event) {
    const aiAssistant = document.getElementById('aiAssistant');
    const aiBtn = document.getElementById('aiAssistantBtn');
    const aiPanel = document.getElementById('aiAssistantPanel');
    
    if (aiAssistantOpen && 
        !aiAssistant.contains(event.target) && 
        !aiBtn.contains(event.target) &&
        !aiPanel.contains(event.target)) {
        toggleAIAssistant();
    }
});

// AI配置相关功能
function showAIConfigModal() {
    const modal = document.getElementById('aiConfigModal');
    loadAIConfig();
    
    // 显示模态框
    modal.classList.add('show');
    
    // 触发内容动画
    setTimeout(() => {
        const content = modal.querySelector('.modal-content');
        if (content) {
            content.style.transform = 'scale(1) translateY(0)';
            content.style.opacity = '1';
        }
    }, 50);
}

function hideAIConfigModal() {
    const modal = document.getElementById('aiConfigModal');
    const content = modal.querySelector('.modal-content');
    
    // 先隐藏内容
    if (content) {
        content.style.transform = 'scale(0.9) translateY(20px)';
        content.style.opacity = '0';
    }
    
    // 延迟隐藏模态框
    setTimeout(() => {
        modal.classList.remove('show');
    }, 300);
}

async function loadAIConfig() {
    try {
        const response = await fetch('/api/ai/config');
        const config = await response.json();
        
        // 填充表单
        document.getElementById('aiName').value = config.assistant.name || 'AI助手';
        document.getElementById('aiModel').value = config.assistant.model || 'gpt-3.5-turbo';
        document.getElementById('aiApiBase').value = config.assistant.api_base || 'https://api.openai.com/v1';
        document.getElementById('aiApiKey').value = config.assistant.api_key || '';
        document.getElementById('aiMaxTokens').value = config.assistant.max_tokens || 500;
        document.getElementById('aiTemperature').value = config.assistant.temperature || 0.7;
        document.getElementById('aiSystemPrompt').value = config.assistant.system_prompt || '';
        document.getElementById('aiWelcomeMessage').value = config.assistant.welcome_message || '';
        
    } catch (error) {
        console.error('加载AI配置失败:', error);
        showNotification('加载AI配置失败', 'error');
    }
}

async function saveAIConfig(event) {
    event.preventDefault();
    
    const config = {
        assistant: {
            name: document.getElementById('aiName').value,
            model: document.getElementById('aiModel').value,
            api_base: document.getElementById('aiApiBase').value,
            api_key: document.getElementById('aiApiKey').value,
            max_tokens: parseInt(document.getElementById('aiMaxTokens').value),
            temperature: parseFloat(document.getElementById('aiTemperature').value),
            system_prompt: document.getElementById('aiSystemPrompt').value,
            welcome_message: document.getElementById('aiWelcomeMessage').value
        }
    };
    
    try {
        const response = await fetch('/api/ai/config', {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(config)
        });
        
        if (response.ok) {
            hideAIConfigModal();
            showNotification('AI配置已保存');
            
            // 更新AI助手头部的名称
            document.querySelector('.ai-assistant-title').textContent = config.assistant.name;
        } else {
            throw new Error('保存失败');
        }
    } catch (error) {
        console.error('保存AI配置失败:', error);
        showNotification('保存AI配置失败', 'error');
    }
}

async function testAIConnection() {
    const testResult = document.getElementById('aiTestResult');
    testResult.innerHTML = '<div class="text-blue-500"><i class="fas fa-spinner fa-spin mr-2"></i>正在测试连接...</div>';
    
    try {
        const response = await fetch('/api/ai/test', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            }
        });
        
        const data = await response.json();
        
        if (data.success) {
            testResult.innerHTML = `
                <div class="text-green-600">
                    <i class="fas fa-check-circle mr-2"></i>连接成功！
                    <div class="text-xs mt-1">回复: ${data.response.substring(0, 50)}...</div>
                </div>
            `;
        } else {
            testResult.innerHTML = `
                <div class="text-red-600">
                    <i class="fas fa-exclamation-circle mr-2"></i>连接失败: ${data.error}
                </div>
            `;
        }
    } catch (error) {
        console.error('测试AI连接失败:', error);
        testResult.innerHTML = `
            <div class="text-red-600">
                <i class="fas fa-exclamation-circle mr-2"></i>连接失败: ${error.message}
            </div>
        `;
    }
}

// AI助手拖动功能
function initializeAIDrag() {
    const aiBtn = document.getElementById('aiAssistantBtn');
    const aiAssistant = document.getElementById('aiAssistant');
    
    if (!aiBtn) return;
    
    // 从localStorage加载保存的位置
    const savedPosition = localStorage.getItem('aiButtonPosition');
    if (savedPosition) {
        try {
            aiButtonPosition = JSON.parse(savedPosition);
            applyAIPosition();
        } catch (e) {
            console.error('解析AI按钮位置失败:', e);
        }
    }
    
    // 添加拖动事件监听器
    aiBtn.addEventListener('mousedown', startAIDrag);
    aiBtn.addEventListener('touchstart', startAIDrag, { passive: false });
    
    // 添加拖动样式类
    aiBtn.classList.add('draggable');
    
    // 防止拖动时触发点击事件
    aiBtn.addEventListener('click', function(e) {
        if (isDragging) {
            e.preventDefault();
            e.stopPropagation();
        }
    });
}

function startAIDrag(e) {
    // 只在左键点击时开始拖动
    if (e.type === 'mousedown' && e.button !== 0) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    const aiBtn = document.getElementById('aiAssistantBtn');
    const aiAssistant = document.getElementById('aiAssistant');
    
    isDragging = true;
    aiBtn.classList.add('dragging');
    
    // 获取鼠标/触摸位置
    const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;
    
    // 计算偏移量
    const rect = aiBtn.getBoundingClientRect();
    dragOffset.x = clientX - rect.left;
    dragOffset.y = clientY - rect.top;
    
    // 添加全局事件监听器
    document.addEventListener('mousemove', doAIDrag);
    document.addEventListener('mouseup', stopAIDrag);
    document.addEventListener('touchmove', doAIDrag, { passive: false });
    document.addEventListener('touchend', stopAIDrag);
    
    // 显示拖动边界指示器
    showDragBoundary();
}

function doAIDrag(e) {
    if (!isDragging) return;
    
    e.preventDefault();
    
    const clientX = e.type.includes('touch') ? e.touches[0].clientX : e.clientX;
    const clientY = e.type.includes('touch') ? e.touches[0].clientY : e.clientY;
    
    // 计算新位置
    let newX = clientX - dragOffset.x;
    let newY = clientY - dragOffset.y;
    
    // 获取窗口尺寸
    const windowWidth = window.innerWidth;
    const windowHeight = window.innerHeight;
    const buttonSize = 60; // 按钮大小
    
    // 限制在窗口范围内
    newX = Math.max(0, Math.min(newX, windowWidth - buttonSize));
    newY = Math.max(0, Math.min(newY, windowHeight - buttonSize));
    
    // 更新位置
    aiButtonPosition.x = newX;
    aiButtonPosition.y = newY;
    
    applyAIPosition();
}

function stopAIDrag(e) {
    if (!isDragging) return;
    
    isDragging = false;
    
    const aiBtn = document.getElementById('aiAssistantBtn');
    aiBtn.classList.remove('dragging');
    
    // 移除全局事件监听器
    document.removeEventListener('mousemove', doAIDrag);
    document.removeEventListener('mouseup', stopAIDrag);
    document.removeEventListener('touchmove', doAIDrag);
    document.removeEventListener('touchend', stopAIDrag);
    
    // 隐藏拖动边界指示器
    hideDragBoundary();
    
    // 保存位置到localStorage
    localStorage.setItem('aiButtonPosition', JSON.stringify(aiButtonPosition));
    
    // 延迟一小段时间后再允许点击，防止拖动结束后立即触发点击
    setTimeout(() => {
        isDragging = false;
    }, 100);
}

function applyAIPosition() {
    const aiAssistant = document.getElementById('aiAssistant');
    if (!aiAssistant) return;
    
    // 应用位置
    aiAssistant.style.left = aiButtonPosition.x + 'px';
    aiAssistant.style.top = aiButtonPosition.y + 'px';
    aiAssistant.style.right = 'auto';
    aiAssistant.style.bottom = 'auto';
}

function showDragBoundary() {
    // 创建或显示边界指示器
    let boundary = document.querySelector('.drag-boundary');
    if (!boundary) {
        boundary = document.createElement('div');
        boundary.className = 'drag-boundary';
        document.body.appendChild(boundary);
    }
    boundary.classList.add('active');
}

function hideDragBoundary() {
    const boundary = document.querySelector('.drag-boundary');
    if (boundary) {
        boundary.classList.remove('active');
    }
}

// 重置AI助手位置
function resetAIPosition() {
    aiButtonPosition = { x: 0, y: 0 };
    const aiAssistant = document.getElementById('aiAssistant');
    if (aiAssistant) {
        aiAssistant.style.left = 'auto';
        aiAssistant.style.top = 'auto';
        aiAssistant.style.right = '16px';
        aiAssistant.style.bottom = '16px';
    }
    localStorage.removeItem('aiButtonPosition');
}


// 移动端功能相关函数
function initializeMobileFeatures() {
    // 检测是否为移动设备
    const isMobile = window.innerWidth <= 768;
    
    if (isMobile) {
        // 移动端初始化
        console.log('移动端模式已启用');
        
        // 添加触摸事件支持
        addTouchSupport();
        
        // 初始化移动端手势
        initMobileGestures();
        
        // 优化移动端滚动
        optimizeMobileScrolling();
    }
    
    // 监听屏幕尺寸变化
    window.addEventListener('resize', debounce(handleResize, 250));
}

// 移动端侧边栏切换
function toggleMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('mobileSidebarOverlay');
    
    if (sidebar.classList.contains('mobile-open')) {
        closeMobileSidebar();
    } else {
        openMobileSidebar();
    }
}

function openMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('mobileSidebarOverlay');
    
    sidebar.classList.add('mobile-open');
    overlay.classList.add('show');
    
    // 防止背景滚动
    document.body.style.overflow = 'hidden';
}

function closeMobileSidebar() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('mobileSidebarOverlay');
    
    sidebar.classList.remove('mobile-open');
    overlay.classList.remove('show');
    
    // 恢复背景滚动
    document.body.style.overflow = '';
}

// 移动端导航
function mobileNavigateToList(listId) {
    // 如果是移动端，先关闭侧边栏
    if (window.innerWidth <= 768) {
        closeMobileSidebar();
    }
    
    // 导航到指定列表
    navigateToList(listId);
    
    // 更新底部导航状态
    updateMobileNavState(listId);
}

// 更新移动端底部导航状态
function updateMobileNavState(listId) {
    const navItems = document.querySelectorAll('.mobile-nav-item');
    navItems.forEach(item => {
        const navListId = item.dataset.navList;
        if (navListId === listId.toString()) {
            item.classList.add('active');
        } else {
            item.classList.remove('active');
        }
    });
}

// 添加触摸支持
function addTouchSupport() {
    // 为任务项添加滑动删除功能
    const taskItems = document.querySelectorAll('.task-item');
    taskItems.forEach(item => {
        let startX = 0;
        let currentX = 0;
        let isDragging = false;
        
        item.addEventListener('touchstart', (e) => {
            startX = e.touches[0].clientX;
            isDragging = true;
            item.style.transition = 'none';
        }, { passive: true });
        
        item.addEventListener('touchmove', (e) => {
            if (!isDragging) return;
            currentX = e.touches[0].clientX;
            const deltaX = currentX - startX;
            
            // 限制滑动距离
            if (deltaX < -50) {
                item.style.transform = `translateX(${Math.max(deltaX, -100)}px)`;
            }
        }, { passive: true });
        
        item.addEventListener('touchend', (e) => {
            if (!isDragging) return;
            isDragging = false;
            
            const deltaX = currentX - startX;
            item.style.transition = 'transform 0.3s ease';
            
            if (deltaX < -80) {
                // 滑动距离足够，显示删除按钮
                item.style.transform = 'translateX(-60px)';
                showDeleteButton(item);
            } else {
                // 恢复原位
                item.style.transform = 'translateX(0)';
            }
        }, { passive: true });
    });
}

// 显示删除按钮
function showDeleteButton(taskItem) {
    // 检查是否已经有删除按钮
    if (taskItem.querySelector('.mobile-delete-btn')) return;
    
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'mobile-delete-btn';
    deleteBtn.innerHTML = '<i class="fas fa-trash"></i>';
    deleteBtn.onclick = (e) => {
        e.stopPropagation();
        const taskId = taskItem.dataset.taskId;
        if (taskId) {
            deleteTask(parseInt(taskId));
        }
    };
    
    taskItem.appendChild(deleteBtn);
    
    // 3秒后自动隐藏
    setTimeout(() => {
        if (deleteBtn.parentNode) {
            deleteBtn.remove();
            taskItem.style.transform = 'translateX(0)';
        }
    }, 3000);
}

// 初始化移动端手势
function initMobileGestures() {
    let touchStartY = 0;
    let touchEndY = 0;
    
    // 监听触摸事件
    document.addEventListener('touchstart', (e) => {
        touchStartY = e.changedTouches[0].screenY;
    }, { passive: true });
    
    document.addEventListener('touchend', (e) => {
        touchEndY = e.changedTouches[0].screenY;
        handleSwipeGesture();
    }, { passive: true });
}

// 处理滑动手势
function handleSwipeGesture() {
    const swipeThreshold = 50;
    const deltaY = touchStartY - touchEndY;
    
    if (Math.abs(deltaY) > swipeThreshold) {
        if (deltaY > 0) {
            // 向上滑动
            handleSwipeUp();
        } else {
            // 向下滑动
            handleSwipeDown();
        }
    }
}

// 处理向上滑动
function handleSwipeUp() {
    // 可以用于显示隐藏的工具栏或执行其他操作
    console.log('向上滑动');
}

// 处理向下滑动
function handleSwipeDown() {
    // 可以用于刷新内容或执行其他操作
    console.log('向下滑动');
}

// 优化移动端滚动
function optimizeMobileScrolling() {
    // 为滚动容器添加平滑滚动
    const scrollContainers = document.querySelectorAll('.overflow-y-auto');
    scrollContainers.forEach(container => {
        container.style.webkitOverflowScrolling = 'touch';
        container.style.scrollBehavior = 'smooth';
    });
}

// 处理屏幕尺寸变化
function handleResize() {
    const isMobile = window.innerWidth <= 768;
    
    if (!isMobile) {
        // 切换到桌面端，关闭移动端侧边栏
        const sidebar = document.getElementById('sidebar');
        const overlay = document.getElementById('mobileSidebarOverlay');
        
        sidebar.classList.remove('mobile-open');
        overlay.classList.remove('show');
        document.body.style.overflow = '';
    }
}

// 移动端任务操作优化
function optimizeMobileTaskInteraction() {
    // 为移动端任务项添加点击反馈
    const taskItems = document.querySelectorAll('.task-item');
    taskItems.forEach(item => {
        item.addEventListener('touchstart', () => {
            item.style.backgroundColor = 'rgba(0, 120, 212, 0.1)';
        }, { passive: true });
        
        item.addEventListener('touchend', () => {
            setTimeout(() => {
                item.style.backgroundColor = '';
            }, 150);
        }, { passive: true });
    });
}

// 移动端输入框优化
function optimizeMobileInputs() {
    const inputs = document.querySelectorAll('input, textarea');
    inputs.forEach(input => {
        // 防止iOS缩放
        input.style.fontSize = '16px';
        
        // 监听焦点事件
        input.addEventListener('focus', () => {
            // 在移动端，当输入框获得焦点时，可以调整视口
            if (window.innerWidth <= 768) {
                setTimeout(() => {
                    input.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 300);
            }
        });
    });
}

// 移动端模态框优化
function optimizeMobileModals() {
    // 为移动端模态框添加更好的体验
    const modals = document.querySelectorAll('.modal');
    modals.forEach(modal => {
        modal.addEventListener('touchmove', (e) => {
            // 防止模态框背景滚动
            if (e.target === modal) {
                e.preventDefault();
            }
        }, { passive: false });
    });
}

// 移动端AI助手优化
function optimizeMobileAI() {
    const aiBtn = document.getElementById('aiAssistantBtn');
    const aiPanel = document.getElementById('aiAssistantPanel');
    
    if (window.innerWidth <= 768) {
        // 移动端AI助手位置调整
        aiBtn.style.bottom = '80px'; // 避开底部导航
    }
}

// 添加移动端CSS类
function addMobileClasses() {
    if (window.innerWidth <= 768) {
        document.body.classList.add('mobile-device');
    } else {
        document.body.classList.remove('mobile-device');
    }
}

// 移动端性能优化
function optimizeMobilePerformance() {
    // 减少移动端的动画效果
    if (window.innerWidth <= 768) {
        const style = document.createElement('style');
        style.textContent = `
            .mobile-device * {
                animation-duration: 0.2s !important;
                transition-duration: 0.2s !important;
            }
        `;
        document.head.appendChild(style);
    }
}

// 初始化所有移动端优化
function initMobileOptimizations() {
    addMobileClasses();
    optimizeMobileTaskInteraction();
    optimizeMobileInputs();
    optimizeMobileModals();
    optimizeMobileAI();
    optimizeMobilePerformance();
}

// 在页面加载完成后调用移动端优化
document.addEventListener('DOMContentLoaded', function() {
    setTimeout(() => {
        initMobileOptimizations();
    }, 100);
});

// 添加移动端删除按钮样式
const mobileDeleteBtnStyle = document.createElement('style');
mobileDeleteBtnStyle.textContent = `
    .mobile-delete-btn {
        position: absolute;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        background: #dc3545;
        color: white;
        border: none;
        border-radius: 50%;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 10;
        box-shadow: 0 2px 8px rgba(220, 53, 69, 0.3);
    }
    
    .mobile-delete-btn:active {
        transform: translateY(-50%) scale(0.95);
    }
    
    /* 移动端任务项样式调整 */
    @media (max-width: 768px) {
        .task-item {
            position: relative;
            overflow: hidden;
        }
        
        .task-item .task-checkbox {
            min-width: 20px;
        }
        
        .task-item .task-title {
            font-size: 16px;
            line-height: 1.4;
            word-break: break-word;
        }
        
        .task-item .text-sm {
            font-size: 12px;
            line-height: 1.3;
        }
        
        .task-item button {
            min-width: 32px;
            min-height: 32px;
        }
    }
`;
document.head.appendChild(mobileDeleteBtnStyle);

// 日历周视图相关功能
async function showCalendarWeekView() {
    try {
        // 隐藏其他页面
        document.getElementById('tasksList').classList.add('hidden');
        document.getElementById('searchResults').classList.add('hidden');
        document.getElementById('calendarWeekView').classList.remove('hidden');
        
        // 更新页面标题
        updatePageHeader('日历周视图', '在周视图时间轴上轻松安排日程');
        
        // 初始化周视图
        if (!currentWeekStart) {
            currentWeekStart = getWeekStart(new Date());
        }
        
        // 默认显示时间轴视图
        calendarViewMode = 'timeline';
        updateCalendarViewButtons();
        
        // 加载周数据
        await loadCalendarWeek();
        
        // 渲染日历视图
        renderCalendarView();
        
    } catch (error) {
        console.error('显示日历周视图失败:', error);
        showNotification('加载日历视图失败', 'error');
    }
}

// 获取周开始日期（周一）
function getWeekStart(date) {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // 调整为周一开始
    return new Date(d.setDate(diff));
}

// 格式化日期为ISO字符串
function formatDateToISO(date) {
    return date.toISOString().split('T')[0];
}

// 加载周数据
async function loadCalendarWeek() {
    try {
        const weekStartStr = formatDateToISO(currentWeekStart);
        const response = await fetch(`/api/calendar/week?week_start=${weekStartStr}`);
        const data = await response.json();
        
        weekTasks = data.days || [];
        updateWeekTitle();
        
    } catch (error) {
        console.error('加载周数据失败:', error);
        showNotification('加载周数据失败', 'error');
    }
}

// 更新周标题
function updateWeekTitle() {
    const weekEnd = new Date(currentWeekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    
    const startDate = currentWeekStart.toLocaleDateString('zh-CN', { 
        month: 'short', 
        day: 'numeric' 
    });
    const endDate = weekEnd.toLocaleDateString('zh-CN', { 
        month: 'short', 
        day: 'numeric' 
    });
    
    const today = new Date();
    const isCurrentWeek = today >= currentWeekStart && today <= weekEnd;
    
    const title = isCurrentWeek ? '本周' : `${startDate} - ${endDate}`;
    document.getElementById('weekTitle').textContent = title;
}

// 渲染日历视图
function renderCalendarView() {
    if (calendarViewMode === 'timeline') {
        renderTimelineView();
    } else {
        renderGridView();
    }
}

// 渲染时间轴视图
function renderTimelineView() {
    const container = document.getElementById('timelineContainer');
    container.innerHTML = '';
    
    // 创建时间标签
    const timeLabels = document.createElement('div');
    timeLabels.className = 'calendar-time-labels';
    
    for (let hour = 0; hour < 24; hour++) {
        const timeLabel = document.createElement('div');
        timeLabel.className = 'calendar-time-label';
        timeLabel.textContent = `${hour.toString().padStart(2, '0')}:00`;
        timeLabels.appendChild(timeLabel);
    }
    
    // 创建日期列容器
    const dayColumnsContainer = document.createElement('div');
    dayColumnsContainer.style.display = 'flex';
    dayColumnsContainer.style.flex = '1';
    
    const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const today = formatDateToISO(new Date());
    
    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(currentWeekStart);
        currentDate.setDate(currentDate.getDate() + dayIndex);
        const dateStr = formatDateToISO(currentDate);
        const isToday = dateStr === today;
        
        const dayColumn = document.createElement('div');
        dayColumn.className = 'calendar-day-column';
        dayColumn.dataset.date = dateStr;
        
        // 日期头部
        const dayHeader = document.createElement('div');
        dayHeader.className = `calendar-day-header ${isToday ? 'calendar-day-today' : ''}`;
        dayHeader.innerHTML = `
            <div>${weekDays[dayIndex]}</div>
            <div style="font-size: 12px; font-weight: normal;">${currentDate.getDate()}</div>
        `;
        dayColumn.appendChild(dayHeader);
        
        // 时间槽容器
        const timeSlots = document.createElement('div');
        timeSlots.className = 'calendar-time-slots';
        timeSlots.style.position = 'relative';
        
        for (let hour = 0; hour < 24; hour++) {
            const timeSlot = document.createElement('div');
            timeSlot.className = 'calendar-time-slot';
            timeSlot.dataset.hour = hour;
            timeSlot.dataset.date = dateStr;
            
            // 添加拖放事件
            timeSlot.addEventListener('dragover', handleCalendarDragOver);
            timeSlot.addEventListener('drop', handleCalendarDrop);
            timeSlot.addEventListener('dragleave', handleCalendarDragLeave);
            
            timeSlots.appendChild(timeSlot);
        }
        
        // 添加任务块
        const dayTasks = weekTasks[dayIndex]?.tasks || [];
        dayTasks.forEach(task => {
            const taskBlock = createCalendarTaskBlock(task);
            timeSlots.appendChild(taskBlock);
        });
        
        dayColumn.appendChild(timeSlots);
        dayColumnsContainer.appendChild(dayColumn);
    }
    
    container.appendChild(timeLabels);
    container.appendChild(dayColumnsContainer);
}

// 渲染宫格视图
function renderGridView() {
    const container = document.getElementById('gridContainer');
    container.innerHTML = '';
    
    const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
    const today = formatDateToISO(new Date());
    
    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(currentWeekStart);
        currentDate.setDate(currentDate.getDate() + dayIndex);
        const dateStr = formatDateToISO(currentDate);
        const isToday = dateStr === today;
        
        const gridDay = document.createElement('div');
        gridDay.className = 'calendar-grid-day';
        
        // 日期头部
        const dayHeader = document.createElement('div');
        dayHeader.className = `calendar-grid-day-header ${isToday ? 'calendar-grid-day-today' : ''}`;
        dayHeader.innerHTML = `
            <div>${weekDays[dayIndex]} ${currentDate.getDate()}</div>
        `;
        gridDay.appendChild(dayHeader);
        
        // 任务列表
        const tasksContainer = document.createElement('div');
        tasksContainer.className = 'calendar-grid-tasks';
        
        const dayTasks = weekTasks[dayIndex]?.tasks || [];
        dayTasks.forEach(task => {
            const taskElement = createCalendarGridTask(task);
            tasksContainer.appendChild(taskElement);
        });
        
        if (dayTasks.length === 0) {
            const emptyMessage = document.createElement('div');
            emptyMessage.className = 'text-gray-400 text-sm text-center py-4';
            emptyMessage.textContent = '暂无任务';
            tasksContainer.appendChild(emptyMessage);
        }
        
        gridDay.appendChild(tasksContainer);
        container.appendChild(gridDay);
    }
}

// 创建日历任务块（时间轴视图）
function createCalendarTaskBlock(task) {
    const taskBlock = document.createElement('div');
    taskBlock.className = `calendar-task-block priority-${task.priority} ${task.completed ? 'completed' : ''}`;
    taskBlock.dataset.taskId = task.id;
    taskBlock.draggable = true;
    
    // 计算位置和高度
    const startHour = task.start_time ? parseInt(task.start_time.split(':')[0]) : 9;
    const endHour = task.end_time ? parseInt(task.end_time.split(':')[0]) : startHour + 1;
    const height = Math.max((endHour - startHour) * 60, 40); // 最小高度40px
    
    taskBlock.style.top = `${startHour * 60}px`;
    taskBlock.style.height = `${height}px`;
    
    taskBlock.innerHTML = `
        <div class="calendar-task-time">${task.start_time || '全天'}</div>
        <div class="calendar-task-title">${task.title}</div>
    `;
    
    // 添加拖拽事件
    taskBlock.addEventListener('dragstart', handleTaskDragStart);
    taskBlock.addEventListener('dragend', handleTaskDragEnd);
    
    // 添加点击事件
    taskBlock.addEventListener('click', () => editTask(task.id));
    
    return taskBlock;
}

// 创建日历任务（宫格视图）
function createCalendarGridTask(task) {
    const taskElement = document.createElement('div');
    taskElement.className = `calendar-grid-task priority-${task.priority} ${task.completed ? 'completed' : ''}`;
    taskElement.dataset.taskId = task.id;
    
    taskElement.innerHTML = `
        ${task.start_time ? `<div class="calendar-grid-task-time">${task.start_time}</div>` : ''}
        <div class="calendar-grid-task-title">${task.title}</div>
    `;
    
    // 添加点击事件
    taskElement.addEventListener('click', () => editTask(task.id));
    
    return taskElement;
}

// 切换日历视图模式
function switchCalendarView(mode) {
    calendarViewMode = mode;
    updateCalendarViewButtons();
    renderCalendarView();
}

// 更新视图按钮状态
function updateCalendarViewButtons() {
    const timelineBtn = document.getElementById('timelineViewBtn');
    const gridBtn = document.getElementById('gridViewBtn');
    
    if (calendarViewMode === 'timeline') {
        timelineBtn.classList.add('active');
        gridBtn.classList.remove('active');
    } else {
        timelineBtn.classList.remove('active');
        gridBtn.classList.add('active');
    }
}

// 周导航功能
function previousWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() - 7);
    loadCalendarWeek().then(() => {
        renderCalendarView();
    });
}

function nextWeek() {
    currentWeekStart.setDate(currentWeekStart.getDate() + 7);
    loadCalendarWeek().then(() => {
        renderCalendarView();
    });
}

function goToToday() {
    currentWeekStart = getWeekStart(new Date());
    loadCalendarWeek().then(() => {
        renderCalendarView();
    });
}

// 拖拽功能
function handleTaskDragStart(e) {
    draggedTask = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.target.innerHTML);
}

function handleTaskDragEnd(e) {
    e.target.classList.remove('dragging');
    draggedTask = null;
    
    // 清除所有拖放区域的高亮
    document.querySelectorAll('.calendar-drop-zone').forEach(zone => {
        zone.remove();
    });
}

function handleCalendarDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    // 创建或更新拖放区域
    const timeSlot = e.target.closest('.calendar-time-slot');
    if (timeSlot) {
        showDropZone(timeSlot);
    }
}

function handleCalendarDragLeave(e) {
    // 检查是否离开了时间槽
    const timeSlot = e.target.closest('.calendar-time-slot');
    if (!timeSlot || !timeSlot.contains(e.relatedTarget)) {
        hideDropZone(timeSlot);
    }
}

function handleCalendarDrop(e) {
    e.preventDefault();
    
    const timeSlot = e.target.closest('.calendar-time-slot');
    if (timeSlot && draggedTask) {
        const taskId = parseInt(draggedTask.dataset.taskId);
        const newDate = timeSlot.dataset.date;
        const newHour = parseInt(timeSlot.dataset.hour);
        
        // 更新任务时间
        updateTaskTime(taskId, newDate, newHour);
    }
    
    hideDropZone(timeSlot);
}

// 显示拖放区域
function showDropZone(timeSlot) {
    hideDropZone(); // 先清除其他区域
    
    const dropZone = document.createElement('div');
    dropZone.className = 'calendar-drop-zone active';
    dropZone.style.position = 'absolute';
    dropZone.style.top = '0';
    dropZone.style.left = '0';
    dropZone.style.right = '0';
    dropZone.style.bottom = '0';
    
    timeSlot.style.position = 'relative';
    timeSlot.appendChild(dropZone);
    calendarDropZone = dropZone;
}

// 隐藏拖放区域
function hideDropZone() {
    if (calendarDropZone) {
        calendarDropZone.remove();
        calendarDropZone = null;
    }
}

// 更新任务时间
async function updateTaskTime(taskId, newDate, newHour) {
    try {
        const startTime = `${newHour.toString().padStart(2, '0')}:00`;
        const endTime = `${(newHour + 1).toString().padStart(2, '0')}:00`;
        
        const response = await fetch(`/api/tasks/${taskId}/time`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                due_date: newDate,
                start_time: startTime,
                end_time: endTime
            })
        });
        
        if (response.ok) {
            showNotification('任务时间已更新');
            await loadCalendarWeek();
            renderCalendarView();
        } else {
            throw new Error('更新失败');
        }
    } catch (error) {
        console.error('更新任务时间失败:', error);
        showNotification('更新任务时间失败', 'error');
    }
}
