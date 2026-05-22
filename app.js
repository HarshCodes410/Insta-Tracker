// ==========================================
// 1. SELECT OUR HTML ELEMENTS
// ==========================================
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const resultsSection = document.getElementById('results-section');

// Global state variables to keep calculated arrays handy for our custom tabs
let dataStore = {
    notFollowingBack: [],
    doesNotFollow: [],
    mutuals: []
};

// ==========================================
// 2. MAKE THE DROP ZONE INTERACTIVE
// ==========================================
dropZone.addEventListener('click', () => fileInput.click());

dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'rgba(255, 0, 168, 0.5)';
    dropZone.style.boxShadow = '0 0 25px rgba(255, 0, 168, 0.1)';
});

dropZone.addEventListener('dragleave', () => {
    dropZone.style.borderColor = 'rgba(255, 255, 255, 0.08)';
    dropZone.style.boxShadow = 'none';
});

dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.style.borderColor = 'rgba(255, 255, 255, 0.08)';
    dropZone.style.boxShadow = 'none';
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        processFiles(files);
    }
});

fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
        processFiles(e.target.files);
    }
});

// ==========================================
// 3. SECURELY READ AND UNZIP DATA LOCAL-SIDE
// ==========================================
async function processFiles(files) {
    let followersList = [];
    let followingList = [];

    resultsSection.style.display = 'block';
    resultsSection.innerHTML = `
        <div style="text-align:center; padding:40px; color:var(--text-muted); font-size:15px; letter-spacing:0.5px;">
            <div class="spinner" style="border: 2px solid rgba(255,255,255,0.05); border-top: 2px solid rgba(255,0,168,0.7); border-radius: 50%; width: 24px; height: 24px; margin: 0 auto 15px auto; animation: spin 0.8s linear infinite;"></div>
            Analyzing datasets securely inside local hardware sandbox...
        </div>
        <style>@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }</style>
    `;

    for (let file of files) {
        if (file.name.endsWith('.zip')) {
            try {
                const zip = await JSZip.loadAsync(file);
                
                const followersFileKey = Object.keys(zip.files).find(path => path.includes('followers_1.json') || path.includes('followers.json'));
                const followingFileKey = Object.keys(zip.files).find(path => path.includes('following.json'));

                if (followersFileKey && followingFileKey) {
                    const followersData = JSON.parse(await zip.files[followersFileKey].async('string'));
                    const followingData = JSON.parse(await zip.files[followingFileKey].async('string'));
                    
                    followersList = parseInstagramJSON(followersData, 'followers');
                    followingList = parseInstagramJSON(followingData, 'following');
                } else {
                    resultsSection.innerHTML = `<div style="color:var(--accent-pink); text-align:center; padding:20px;">Could not find followers_1.json or following.json within the root paths of this archive.</div>`;
                    return;
                }
            } catch (error) {
                resultsSection.innerHTML = `<div style="color:var(--accent-pink); text-align:center; padding:20px;">ZIP decompression fault: ${error.message}</div>`;
                return;
            }
        } else if (file.name.endsWith('.json')) {
            const text = await file.text();
            const jsonData = JSON.parse(text);
            
            if (file.name.includes('follower')) {
                followersList = parseInstagramJSON(jsonData, 'followers');
            } else if (file.name.includes('following')) {
                followingList = parseInstagramJSON(jsonData, 'following');
            }
        }
    }

    if (followersList.length > 0 && followingList.length > 0) {
        analyzeConnections(followersList, followingList);
    } else {
        resultsSection.innerHTML = `<div style="text-align:center; padding:30px; color:var(--accent-orange); font-size:14px;">File matching verification mismatch. Drop the absolute raw .zip folder or supply both individual lists.</div>`;
    }
}

// ==========================================
// 4. METICULOUS PATH NORMALIZATION
// ==========================================
function parseInstagramJSON(jsonData, type) {
    let extractedArray = [];

    if (type === 'followers') {
        if (Array.isArray(jsonData)) {
            extractedArray = jsonData;
        } else if (jsonData && jsonData.relationships_followers) {
            extractedArray = jsonData.relationships_followers;
        }
        
        return extractedArray.map(item => {
            if (item && item.string_list_data && item.string_list_data[0]) {
                const node = item.string_list_data[0];
                if (node.value) return node.value.replace('_u/', '').replace(/[\/]/g, '').trim().toLowerCase();
                if (node.href) {
                    const parts = node.href.split('instagram.com/')[1];
                    if (parts) return parts.replace('_u/', '').replace(/[\/]/g, '').trim().toLowerCase();
                }
            }
            return null;
        }).filter(Boolean);

    } else if (type === 'following') {
        if (jsonData && jsonData.relationships_following) {
            extractedArray = jsonData.relationships_following;
        } else if (Array.isArray(jsonData)) {
            extractedArray = jsonData;
        }

        return extractedArray.map(item => {
            if (item) {
                if (item.string_list_data && item.string_list_data[0]) {
                    const node = item.string_list_data[0];
                    if (node.href) {
                        const parts = node.href.split('instagram.com/')[1];
                        if (parts) return parts.replace('_u/', '').replace(/[\/]/g, '').trim().toLowerCase();
                    }
                    if (node.value) return node.value.replace('_u/', '').replace(/[\/]/g, '').trim().toLowerCase();
                }
                if (item.title) return item.title.replace('_u/', '').replace(/[\/]/g, '').trim().toLowerCase();
            }
            return null;
        }).filter(Boolean);
    }
    return [];
}

// ==========================================
// 5. MATH ENGINE COMPARISON
// ==========================================
function analyzeConnections(followers, following) {
    const followersSet = new Set(followers);
    const followingSet = new Set(following);

    // Compute intersections accurately using strict Hash Lookups
    dataStore.notFollowingBack = following.filter(user => !followersSet.has(user)); 
    dataStore.doesNotFollow = followers.filter(user => !followingSet.has(user));        
    dataStore.mutuals = following.filter(user => followersSet.has(user));      

    // Initial render: show 'notFollowingBack' tab list automatically first
    renderDashboardUI('notFollowingBack');
}

// ==========================================
// 6. RENDER RE-ENGINEERED GLASS UI
// ==========================================
function renderDashboardUI(activeTab) {
    let currentList = [];
    let activeColor = '';
    let descriptionText = '';

    if (activeTab === 'notFollowingBack') {
        currentList = dataStore.notFollowingBack;
        activeColor = '#ff00a8'; 
        descriptionText = 'Accounts you follow, but they do not follow your profile back.';
    } else if (activeTab === 'doesNotFollow') {
        currentList = dataStore.doesNotFollow;
        activeColor = '#ffb800'; 
        descriptionText = 'Accounts that follow you, but you have not followed back yet.';
    } else if (activeTab === 'mutuals') {
        currentList = dataStore.mutuals;
        activeColor = '#10b981'; 
        descriptionText = 'Healthy connections. You follow each other mutually.';
    }

    resultsSection.innerHTML = `
        <div style="margin-top: 50px; animation: fadeIn 0.4s ease-out;">
            
            <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.05); display: flex; padding: 6px; border-radius: 14px; margin-bottom: 25px; gap: 4px; overflow-x: auto;">
                <button onclick="renderDashboardUI('mutuals')" style="flex: 1; min-width: 120px; border: none; padding: 12px 16px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); background: ${activeTab === 'mutuals' ? 'rgba(16, 185, 129, 0.12)' : 'transparent'}; color: ${activeTab === 'mutuals' ? '#10b981' : 'var(--text-muted)'}; border: ${activeTab === 'mutuals' ? '1px solid rgba(16, 185, 129, 0.25)' : '1px solid transparent'}; text-wrap: nowrap;">
                    Mutuals (${dataStore.mutuals.length})
                </button>
                <button onclick="renderDashboardUI('doesNotFollow')" style="flex: 1; min-width: 170px; border: none; padding: 12px 16px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); background: ${activeTab === 'doesNotFollow' ? 'rgba(255, 184, 0, 0.12)' : 'transparent'}; color: ${activeTab === 'doesNotFollow' ? '#ffb800' : 'var(--text-muted)'}; border: ${activeTab === 'doesNotFollow' ? '1px solid rgba(255, 184, 0, 0.25)' : '1px solid transparent'}; text-wrap: nowrap;">
                    Person you don't follow (${dataStore.doesNotFollow.length})
                </button>
                <button onclick="renderDashboardUI('notFollowingBack')" style="flex: 1; min-width: 200px; border: none; padding: 12px 16px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1); background: ${activeTab === 'notFollowingBack' ? 'rgba(255, 0, 168, 0.12)' : 'transparent'}; color: ${activeTab === 'notFollowingBack' ? '#ff00a8' : 'var(--text-muted)'}; border: ${activeTab === 'notFollowingBack' ? '1px solid rgba(255, 0, 168, 0.25)' : '1px solid transparent'}; text-wrap: nowrap;">
                    Person who doesn't follow back (${dataStore.notFollowingBack.length})
                </button>
            </div>

            <div style="background: rgba(255, 255, 255, 0.01); border: 1px solid rgba(255, 255, 255, 0.04); padding: 30px; border-radius: 20px; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); transition: all 0.3s ease;">
                <p style="font-size: 14px; color: var(--text-muted); margin-bottom: 25px; letter-spacing: 0.3px; display: flex; align-items: center; gap: 8px;">
                    <span style="display:inline-block; width:6px; height:6px; border-radius:50%; background:${activeColor};"></span>
                    ${descriptionText}
                </p>
                
                <div style="max-height: 450px; overflow-y: auto; padding-right: 5px;" class="custom-scroll">
                    ${currentList.length === 0 
                        ? `<div style="text-align:center; padding:60px 20px; color:var(--text-muted); font-size:14px; letter-spacing:0.3px;">List empty. Perfect matching parameter scores met.</div>` 
                        : `<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px;">
                            ${currentList.map((user, idx) => `
                                <div style="background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255, 255, 255, 0.04); padding: 14px 18px; border-radius: 12px; display: flex; align-items: center; justify-content: space-between; transition: all 0.2s ease; transform: translateY(0);" onmouseenter="this.style.background='rgba(255,255,255,0.04)'; this.style.transform='translateY(-2px)';" onmouseleave="this.style.background='rgba(255,255,255,0.02)'; this.style.transform='translateY(0)';">
                                    <span style="font-size: 14px; font-weight: 500; color: var(--text-main); letter-spacing:0.2px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; max-width: 170px;">
                                        @${user}
                                    </span>
                                    <a href="https://instagram.com/${user}" target="_blank" style="color: ${activeColor}; opacity: 0.7; font-size: 11px; font-weight: 600; text-decoration: none; text-transform: uppercase; letter-spacing: 1px; padding: 4px 8px; border-radius: 6px; background: rgba(255,255,255,0.02); transition: all 0.2s;" onmouseenter="this.style.opacity='1'; this.style.background='rgba(255,255,255,0.06)';" onmouseleave="this.style.opacity='0.7'; this.style.background='rgba(255,255,255,0.02)';">
                                        View
                                    </a>
                                </div>
                            `).join('')}
                           </div>`
                    }
                </div>
            </div>
        </div>
        
        <style>
            @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
            .custom-scroll::-webkit-scrollbar { width: 5px; }
            .custom-scroll::-webkit-scrollbar-track { background: transparent; }
            .custom-scroll::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.08); border-radius: 10px; }
            .custom-scroll::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.15); }
        </style>
    `;
}

// ==========================================
// 7. MODAL BUTTON CONNECTION ENGINE
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const cardGuideBtn = document.getElementById('card-guide-btn');
    if (cardGuideBtn) {
        cardGuideBtn.addEventListener('click', openModalHandler);
    }
});

// ==========================================
// 8. 8-STEP SCREENSHOT DATA OBJECTS
// ==========================================
const guideSteps = [
    { 
        title: "Go to Profile Icon", 
        text: "Tap your profile picture icon located in the bottom right corner of the screen.", 
        img: "image1.png"
    },
    { 
        title: "Click on 3 Lines", 
        text: "Tap the three horizontal lines (hamburger menu) in the top-right corner of your profile screen.", 
        img: "image2.png"
    },
    { 
        title: "Go to Accounts Centre", 
        text: "Select the 'Accounts Centre' option at the top of the settings list menu.", 
        img: "image3.png"
    },
    { 
        title: "Your Information and Permissions", 
        text: "Scroll into the Account Settings section and click on 'Your information and permissions'.", 
        img: "image4.png"
    },
    { 
        title: "Click on Export", 
        text: "Select the 'Export' option.", 
        img: "image5.png"
    },
    { 
        title: "Request download", 
        text: "add your email -> you can select time range also. -> you can customize information to downoad just about conections(clear all other info). -> change to json -> and switch to low quality", 
        img: "image6.png"
    },
    { 
        title: "You will get an email with a download link.", 
        text: "Once you receive the email( may take 2 to 5 minutes ), click on the provided download link to get your data. It will be in a .zip format.", 
        img: "image7.png"
    },
    { 
        title: "Again go back to export page", 
        text: "from your past history column (may take few minutes to available the download option) , clcik on the download button to get the file and then drop it in the dropzone to see your results", 
        img: "image8.png"
    }
];

let currentStepIndex = 0;

// ==========================================
// 9. MODAL INTERACTIVE POPUP ENGINE
// ==========================================
function openModalHandler() {
    currentStepIndex = 0;
    let modal = document.getElementById('guide-modal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'guide-modal';
        modal.style.cssText = `
            position: fixed; top: 0; left: 0; width: 100%; height: 100%;
            background: rgba(7, 8, 12, 0.85); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
            display: flex; align-items: center; justify-content: center; z-index: 1000;
            animation: modalFadeIn 0.2s ease-out;
        `;
        document.body.appendChild(modal);
    }
    renderModalContent(modal);
}

function renderModalContent(modal) {
    const step = guideSteps[currentStepIndex];
    modal.innerHTML = `
        <div style="background: #11141d; border: 1px solid rgba(255, 255, 255, 0.06); width: 90%; max-width: 480px; border-radius: 24px; padding: 24px; box-shadow: 0 20px 40px rgba(0,0,0,0.5); position: relative; display: flex; flex-direction: column; gap: 16px;">
            <button id="close-modal-btn" style="position: absolute; top: 16px; right: 16px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); color: #fff; width: 32px; height: 32px; border-radius: 50%; cursor: pointer; font-size: 14px; display: flex; align-items: center; justify-content: center;">✕</button>
            <div style="font-size: 11px; font-weight: 700; color: #ff00a8; text-transform: uppercase; letter-spacing: 1px;">Step ${currentStepIndex + 1} of 8</div>
            <div>
                <h3 style="margin: 0 0 6px 0; font-size: 18px; color: #fff; font-weight: 600; font-family: 'Segoe UI', sans-serif;">${step.title}</h3>
                <p style="margin: 0; font-size: 13px; color: #9ba1b0; line-height: 1.4; font-family: 'Segoe UI', sans-serif;">${step.text}</p>
            </div>
            <div style="background: #090b10; border-radius: 14px; overflow: hidden; border: 1px solid rgba(255,255,255,0.04); display: flex; justify-content: center; align-items: center; min-height: 250px; max-height: 380px;">
                <img src="${step.img}" alt="${step.title}" style="max-width: 100%; max-height: 100%; object-fit: contain;">
            </div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
                <button id="prev-step-btn" ${currentStepIndex === 0 ? 'disabled' : ''} style="padding: 10px 16px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.05); background: ${currentStepIndex === 0 ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.03)'}; color: ${currentStepIndex === 0 ? '#475569' : '#fff'}; cursor: ${currentStepIndex === 0 ? 'not-allowed' : 'pointer'}; font-size: 13px; font-weight: 600;">Previous</button>
                <button id="next-step-btn" style="padding: 10px 20px; border-radius: 10px; border: none; background: linear-gradient(135deg, #ff00a8 0%, #ffb800 100%); color: #fff; cursor: pointer; font-size: 13px; font-weight: 600;">
                    ${currentStepIndex === 7 ? 'Finish' : 'Next'}
                </button>
            </div>
        </div>
        <style>@keyframes modalFadeIn { from { opacity: 0; } to { opacity: 1; } }</style>
    `;

    document.getElementById('close-modal-btn').addEventListener('click', () => modal.remove());
    document.getElementById('prev-step-btn').addEventListener('click', () => {
        if (currentStepIndex > 0) { currentStepIndex--; renderModalContent(modal); }
    });
    document.getElementById('next-step-btn').addEventListener('click', () => {
        if (currentStepIndex < 7) { currentStepIndex++; renderModalContent(modal); } else { modal.remove(); }
    });
}