import React, {useEffect, useRef, useState} from 'react';
import Head from '@docusaurus/Head';
import Layout from '@theme/Layout';
import StarTrailBackground from '@site/src/gsnd5130_gp3/StarTrailBackground';

const SURVEY_LINK_SELECTOR = 'a[href^="https://forms.cloud.microsoft/"]';
const SURVEY_AUTO_OPEN_DELAY_MS = 20000;
const GAME_STYLE_RULES = `
tw-story{background-color:transparent}
tw-passage{background-color:rgba(0,0,0,0.8);padding:1em}
@keyframes survey-link-flash{from{color:#4da3ff}to{color:#fff}}
${SURVEY_LINK_SELECTOR}{animation:survey-link-flash 0.5s ease-in-out infinite alternate}
.survey-countdown{margin-top:0.5em;font-size:0.7em;color:#ccc}
`;
const GROUP_STORAGE_KEY = 'gsnd5130_gp3_group';
const GROUPS = ['control', 'experiment'];
const LANGUAGE_SETTINGS = {
    en: {
        htmlLang: 'en',
        extraGameStyleRules: '',
        gamePageLoaders: {
            control: () => import('@site/src/gsnd5130_gp3/control.html'),
            experiment: () => import('@site/src/gsnd5130_gp3/experiment.html'),
        },
        formatCountdown: (remainingSeconds) => `The survey will open automatically in ${remainingSeconds} s.`,
    },
    zh: {
        htmlLang: 'zh-Hans',
        extraGameStyleRules: 'tw-story{font-family:sans-serif}',
        gamePageLoaders: {
            control: () => import('@site/src/gsnd5130_gp3/zh/control.html'),
            experiment: () => import('@site/src/gsnd5130_gp3/zh/experiment.html'),
        },
        formatCountdown: (remainingSeconds) => `问卷将在 ${remainingSeconds} 秒后自动打开。`,
    },
};

function pickRandomGroup() {
    return GROUPS[Math.floor(Math.random() * GROUPS.length)];
}

function loadOrAssignGroup() {
    try {
        const storedGroup = window.localStorage.getItem(GROUP_STORAGE_KEY);
        if (GROUPS.includes(storedGroup)) {
            return storedGroup;
        }
        const assignedGroup = pickRandomGroup();
        window.localStorage.setItem(GROUP_STORAGE_KEY, assignedGroup);
        return assignedGroup;
    } catch (error) {
        console.warn('localStorage is unavailable, group assignment will not persist.', error);
        return pickRandomGroup();
    }
}

function openSurvey(surveyUrl) {
    const surveyWindow = window.open(surveyUrl, '_blank');
    if (surveyWindow) {
        surveyWindow.opener = null;
        return;
    }
    window.location.assign(surveyUrl);
}

function watchSurveyLink(gameDocument, formatCountdown) {
    let countdownIntervalId = 0;
    let countdownElement = null;
    const cancelAutoOpen = () => {
        window.clearInterval(countdownIntervalId);
        countdownElement?.remove();
    };
    const observer = new MutationObserver(scheduleAutoOpenOnceLinkAppears);

    function scheduleAutoOpenOnceLinkAppears() {
        const surveyLink = gameDocument.querySelector(SURVEY_LINK_SELECTOR);
        if (!surveyLink) {
            return;
        }
        observer.disconnect();
        countdownElement = gameDocument.createElement('div');
        countdownElement.className = 'survey-countdown';
        surveyLink.after(countdownElement);
        const autoOpenDeadline = Date.now() + SURVEY_AUTO_OPEN_DELAY_MS;
        const updateCountdown = () => {
            const remainingSeconds = Math.ceil((autoOpenDeadline - Date.now()) / 1000);
            if (remainingSeconds <= 0) {
                cancelAutoOpen();
                openSurvey(surveyLink.href);
                return;
            }
            countdownElement.textContent = formatCountdown(remainingSeconds);
        };
        updateCountdown();
        countdownIntervalId = window.setInterval(updateCountdown, 250);
        surveyLink.addEventListener('click', cancelAutoOpen);
        surveyLink.addEventListener('auxclick', cancelAutoOpen);
    }

    observer.observe(gameDocument.body, {childList: true, subtree: true});
    scheduleAutoOpenOnceLinkAppears();
    return () => {
        observer.disconnect();
        cancelAutoOpen();
    };
}

export default function Gsnd5130Gp3Page({language}) {
    const settings = LANGUAGE_SETTINGS[language];
    const [pageHtml, setPageHtml] = useState(null);
    const stopWatchingSurveyLinkRef = useRef(null);

    useEffect(() => () => stopWatchingSurveyLinkRef.current?.(), []);

    useEffect(() => {
        settings.gamePageLoaders[loadOrAssignGroup()]()
            .then((pageModule) => setPageHtml(pageModule.default.replace('</head>', `<style>${GAME_STYLE_RULES}${settings.extraGameStyleRules}</style></head>`)))
            .catch((error) => console.error('Failed to load the game page.', error));
    }, [settings]);

    return (
        <Layout title="GSND 5130">
            <Head>
                <html lang={settings.htmlLang}/>
            </Head>
            <main style={{position: 'relative', height: 'calc(100dvh - var(--ifm-navbar-height))', overflow: 'hidden', backgroundColor: '#000'}}>
                <StarTrailBackground/>
                {pageHtml && (
                    <iframe
                        title="GSND 5130"
                        srcDoc={pageHtml}
                        onLoad={(event) => {
                            stopWatchingSurveyLinkRef.current?.();
                            stopWatchingSurveyLinkRef.current = watchSurveyLink(event.currentTarget.contentDocument, settings.formatCountdown);
                        }}
                        style={{position: 'relative', display: 'block', width: '100%', height: '100%', border: 'none', backgroundColor: 'transparent', colorScheme: 'normal'}}
                    />
                )}
            </main>
        </Layout>
    );
}
