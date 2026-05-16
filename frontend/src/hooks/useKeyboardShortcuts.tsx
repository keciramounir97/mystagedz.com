import { useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useNotifications } from '../components/Notifications';
import toast from 'react-hot-toast';

interface KeyboardShortcut {
  key: string;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  action: () => void;
  description: string;
  category: 'navigation' | 'action' | 'search' | 'theme' | 'accessibility';
  global?: boolean;
}

interface UseKeyboardShortcutsOptions {
  enabled?: boolean;
  showHelp?: boolean;
}

export const useKeyboardShortcuts = (options: UseKeyboardShortcutsOptions = {}) => {
  const { enabled = true, showHelp = true } = options;
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { addNotification } = useNotifications();
  const shortcutsRef = useRef<KeyboardShortcut[]>([]);

  const navigateTo = useCallback((path: string) => {
    navigate(path);
  }, [navigate]);

  const toggleTheme = useCallback(() => {
    // Theme toggle logic
    const currentTheme = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.remove('dark', 'light');
    document.documentElement.classList.add(newTheme);
    toast.success(`Thème ${newTheme === 'dark' ? 'sombre' : 'clair'} activé`);
  }, []);

  const focusSearch = useCallback(() => {
    const searchInput = document.querySelector('input[type="text"], input[placeholder*="rechercher"]') as HTMLInputElement;
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }, []);

  const showShortcutsHelp = useCallback(() => {
    const shortcuts = shortcutsRef.current;
    const groupedShortcuts = shortcuts.reduce((acc, shortcut) => {
      if (!acc[shortcut.category]) {
        acc[shortcut.category] = [];
      }
      acc[shortcut.category].push(shortcut);
      return acc;
    }, {} as Record<string, KeyboardShortcut[]>);

    const helpContent = Object.entries(groupedShortcuts)
      .map(([category, categoryShortcuts]) => {
        const categoryTitle = {
          navigation: 'Navigation',
          action: 'Actions',
          search: 'Recherche',
          theme: 'Thème',
          accessibility: 'Accessibilité'
        }[category];

        return `
          <div class="mb-4">
            <h4 class="font-semibold text-white mb-2">${categoryTitle}</h4>
            ${categoryShortcuts.map(shortcut => `
              <div class="flex justify-between items-center py-1">
                <span class="text-gray-300">${shortcut.description}</span>
                <span class="text-blue-400 font-mono text-sm">${getShortcutKey(shortcut)}</span>
              </div>
            `).join('')}
          </div>
        `;
      }).join('');

    // Create and show help modal
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4';
    modal.innerHTML = `
      <div class="bg-gray-900 rounded-xl border border-gray-700 p-6 max-w-2xl w-full max-h-[80vh] overflow-y-auto">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-xl font-bold text-white">Raccourcis clavier</h3>
          <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-white">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </button>
        </div>
        ${helpContent}
      </div>
    `;
    document.body.appendChild(modal);

    // Close on escape
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        modal.remove();
        document.removeEventListener('keydown', handleEscape);
      }
    };
    document.addEventListener('keydown', handleEscape);

    // Close on background click
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.remove();
        document.removeEventListener('keydown', handleEscape);
      }
    });
  }, []);

  const getShortcutKey = (shortcut: KeyboardShortcut): string => {
    const parts = [];
    if (shortcut.ctrlKey) parts.push('Ctrl');
    if (shortcut.altKey) parts.push('Alt');
    if (shortcut.shiftKey) parts.push('Shift');
    if (shortcut.metaKey) parts.push('Cmd');
    parts.push(shortcut.key.toUpperCase());
    return parts.join(' + ');
  };

  // Define shortcuts based on user role
  const getShortcuts = useCallback((): KeyboardShortcut[] => {
    const baseShortcuts: KeyboardShortcut[] = [
      // Navigation shortcuts
      {
        key: 'h',
        action: () => navigateTo('/'),
        description: 'Accueil',
        category: 'navigation'
      },
      {
        key: 'd',
        ctrlKey: true,
        action: () => {
          if (user?.role === 'STUDENT') navigateTo('/student/dashboard');
          else if (user?.role === 'ENCADREUR') navigateTo('/encadreur/dashboard');
          else if (user?.role === 'ADMIN_RH') navigateTo('/admin/dashboard');
        },
        description: 'Tableau de bord',
        category: 'navigation'
      },
      // Search shortcuts
      {
        key: '/',
        action: (e) => {
          e.preventDefault();
          focusSearch();
        },
        description: 'Rechercher',
        category: 'search'
      },
      {
        key: 'k',
        ctrlKey: true,
        action: (e) => {
          e.preventDefault();
          focusSearch();
        },
        description: 'Recherche rapide',
        category: 'search'
      },
      // Theme shortcuts
      {
        key: 't',
        ctrlKey: true,
        action: toggleTheme,
        description: 'Changer le thème',
        category: 'theme'
      },
      // Accessibility shortcuts
      {
        key: '?',
        action: showShortcutsHelp,
        description: 'Afficher l\'aide',
        category: 'accessibility'
      },
      {
        key: 'Escape',
        action: () => {
          // Close modals and dropdowns
          const modals = document.querySelectorAll('[role="dialog"], .modal');
          modals.forEach(modal => {
            if (modal instanceof HTMLElement) {
              modal.style.display = 'none';
            }
          });
        },
        description: 'Fermer les modales',
        category: 'accessibility'
      }
    ];

    // Role-specific shortcuts
    if (user?.role === 'STUDENT') {
      baseShortcuts.push(
        {
          key: '1',
          ctrlKey: true,
          action: () => navigateTo('/student/dashboard'),
          description: 'Tableau de bord étudiant',
          category: 'navigation'
        },
        {
          key: '2',
          ctrlKey: true,
          action: () => navigateTo('/student/request'),
          description: 'Demande de stage',
          category: 'navigation'
        },
        {
          key: '3',
          ctrlKey: true,
          action: () => navigateTo('/student/documents'),
          description: 'Documents',
          category: 'navigation'
        },
        {
          key: '4',
          ctrlKey: true,
          action: () => navigateTo('/student/report'),
          description: 'Rapport de stage',
          category: 'navigation'
        },
        {
          key: '5',
          ctrlKey: true,
          action: () => navigateTo('/student/progress'),
          description: 'Suivi de demande',
          category: 'navigation'
        }
      );
    }

    if (user?.role === 'ENCADREUR') {
      baseShortcuts.push(
        {
          key: '1',
          ctrlKey: true,
          action: () => navigateTo('/encadreur/dashboard'),
          description: 'Tableau de bord encadreur',
          category: 'navigation'
        },
        {
          key: '2',
          ctrlKey: true,
          action: () => navigateTo('/encadreur/students'),
          description: 'Stagiaires',
          category: 'navigation'
        },
        {
          key: '3',
          ctrlKey: true,
          action: () => navigateTo('/encadreur/feedback'),
          description: 'Évaluations',
          category: 'navigation'
        },
        {
          key: '4',
          ctrlKey: true,
          action: () => navigateTo('/encadreur/notes'),
          description: 'Présence',
          category: 'navigation'
        },
        {
          key: '5',
          ctrlKey: true,
          action: () => navigateTo('/encadreur/subjects'),
          description: 'Sujets de stage',
          category: 'navigation'
        }
      );
    }

    if (user?.role === 'ADMIN_RH') {
      baseShortcuts.push(
        {
          key: '1',
          ctrlKey: true,
          action: () => navigateTo('/admin/dashboard'),
          description: 'Tableau de bord admin',
          category: 'navigation'
        },
        {
          key: '2',
          ctrlKey: true,
          action: () => navigateTo('/admin/requests'),
          description: 'Candidatures',
          category: 'navigation'
        },
        {
          key: '3',
          ctrlKey: true,
          action: () => navigateTo('/admin/offers'),
          description: 'Offres de stage',
          category: 'navigation'
        },
        {
          key: '4',
          ctrlKey: true,
          action: () => navigateTo('/admin/users'),
          description: 'Utilisateurs',
          category: 'navigation'
        },
        {
          key: '5',
          ctrlKey: true,
          action: () => navigateTo('/admin/progress'),
          description: 'Statistiques',
          category: 'navigation'
        }
      );
    }

    // Action shortcuts
    baseShortcuts.push(
      {
        key: 'n',
        ctrlKey: true,
        action: () => {
          // Trigger "Add new" action if available
          const addButton = document.querySelector('button:has([aria-label*="ajouter"], button:has([aria-label*="créer"], button:has([aria-label*="nouveau"]'))') as HTMLButtonElement;
          if (addButton) {
            addButton.click();
          } else {
            toast.info('Aucune action "Nouveau" disponible sur cette page');
          }
        },
        description: 'Nouveau',
        category: 'action'
      },
      {
        key: 's',
        ctrlKey: true,
        action: () => {
          // Trigger save action if available
          const saveButton = document.querySelector('button[type="submit"], button:has([aria-label*="enregistrer"], button:has([aria-label*="sauvegarder"]'))') as HTMLButtonElement;
          if (saveButton) {
            saveButton.click();
          } else {
            toast.info('Aucune action "Enregistrer" disponible sur cette page');
          }
        },
        description: 'Enregistrer',
        category: 'action'
      },
      {
        key: 'l',
        ctrlKey: true,
        action: logout,
        description: 'Déconnexion',
        category: 'action'
      }
    );

    return baseShortcuts;
  }, [user, navigateTo, toggleTheme, focusSearch, showShortcutsHelp, logout]);

  useEffect(() => {
    if (!enabled) return;

    const shortcuts = getShortcuts();
    shortcutsRef.current = shortcuts;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Don't trigger shortcuts when typing in input fields
      const target = event.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.contentEditable === 'true') {
        // Allow certain shortcuts even in input fields
        if (!event.ctrlKey && !event.altKey && !event.metaKey) return;
        if (event.key !== 'Escape' && event.key !== 'Enter') return;
      }

      const matchingShortcut = shortcuts.find(shortcut => {
        const keyMatches = shortcut.key.toLowerCase() === event.key.toLowerCase();
        const ctrlMatches = shortcut.ctrlKey === event.ctrlKey;
        const altMatches = shortcut.altKey === event.altKey;
        const shiftMatches = shortcut.shiftKey === event.shiftKey;
        const metaMatches = shortcut.metaKey === event.metaKey;

        return keyMatches && ctrlMatches && altMatches && shiftMatches && metaMatches;
      });

      if (matchingShortcut) {
        event.preventDefault();
        event.stopPropagation();
        matchingShortcut.action(event);
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [enabled, getShortcuts]);

  return {
    shortcuts: shortcutsRef.current,
    showHelp: showShortcutsHelp
  };
};

export default useKeyboardShortcuts;
