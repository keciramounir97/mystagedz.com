# StageHub Frontend - Modern React TypeScript Application

A comprehensive, enterprise-grade frontend application built with React, TypeScript, and modern web technologies for managing internship programs.

## 🚀 Features

### Core Functionality
- **Multi-Role System**: Student, Supervisor, and Admin dashboards
- **Real-time Updates**: WebSocket integration for live data synchronization
- **Advanced Search**: Global search with autocomplete across all entities
- **Data Management**: CRUD operations with advanced filtering and sorting
- **File Management**: Drag-and-drop uploads with progress tracking
- **Notifications**: Real-time toast notifications and activity feeds

### Advanced Features
- **PWA Capabilities**: Offline support, installable app
- **Performance Monitoring**: Core Web Vitals tracking and analytics
- **Security**: Enterprise-grade authentication and threat detection
- **Data Export**: Multiple formats (CSV, Excel, PDF, JSON)
- **Virtualization**: Infinite scroll and virtual lists for large datasets
- **Keyboard Shortcuts**: Comprehensive keyboard navigation
- **Theme System**: Dark/light theme with system detection
- **Error Boundaries**: Robust error handling and reporting

### UI/UX Features
- **Responsive Design**: Mobile-first responsive layouts
- **Accessibility**: WCAG compliance throughout
- **Loading States**: Professional loading experiences
- **Data Visualization**: Interactive charts and graphs
- **Modal System**: Flexible modal components
- **Form Validation**: Advanced form handling with React Hook Form

## 🛠️ Technology Stack

### Frontend
- **React 18**: Modern React with hooks and concurrent features
- **TypeScript**: Full type safety and enhanced developer experience
- **Tailwind CSS**: Utility-first CSS framework
- **React Router**: Declarative routing with protected routes
- **React Hook Form**: Performant form management
- **Zod**: Schema validation
- **React Hot Toast**: Beautiful notifications
- **Heroicons**: Consistent icon library

### Development Tools
- **Vite**: Fast build tool and development server
- **ESLint**: Code linting and formatting
- **Prettier**: Code formatting
- **TypeScript**: Static type checking

### Performance & Monitoring
- **Web Vitals**: Performance metrics tracking
- **Service Worker**: Offline caching and background sync
- **Virtual Scrolling**: Efficient rendering of large datasets
- **Lazy Loading**: Code splitting and component lazy loading

## 📁 Project Structure

```
newFrontend/
├── public/                 # Static assets
│   ├── manifest.json      # PWA manifest
│   ├── sw.js             # Service worker
│   └── icons/            # App icons
├── src/
│   ├── components/        # Reusable UI components
│   │   ├── Charts/       # Data visualization
│   │   ├── Form/         # Form components
│   │   ├── Layout/       # Layout components
│   │   └── ...           # Other components
│   ├── contexts/         # React contexts
│   │   ├── AuthContext.tsx
│   │   ├── ThemeContext.tsx
│   │   └── LanguageContext.tsx
│   ├── hooks/            # Custom React hooks
│   │   ├── useWebSocket.tsx
│   │   ├── usePerformanceMonitor.tsx
│   │   ├── useSecurity.tsx
│   │   └── ...
│   ├── pages/            # Page components
│   │   ├── admin/        # Admin pages
│   │   ├── student/      # Student pages
│   │   ├── supervisor/   # Supervisor pages
│   │   └── ...
│   ├── styles/           # Global styles
│   ├── types/            # TypeScript type definitions
│   └── utils/            # Utility functions
├── package.json
├── tsconfig.json
├── vite.config.ts
└── README.md
```

## 🚀 Getting Started

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Modern web browser

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd prototype-sa-ha/frontend
```

2. Install dependencies:
```bash
npm install
```

3. Start development server:
```bash
npm run dev
```

4. Build for production:
```bash
npm run build
```

5. Preview production build:
```bash
npm run preview
```

## 🔧 Configuration

### Environment Variables
Create a `.env` file in the root directory:

```env
VITE_API_URL=/api
VITE_WS_URL=/socket.io
VITE_APP_NAME=StageHub
VITE_APP_VERSION=2.0.0
```

### Backend Integration
The frontend is designed to work with the backend API at `http://localhost:5000`. Ensure the backend is running before starting the frontend.

## 📱 PWA Features

The application includes Progressive Web App capabilities:

- **Offline Support**: Works without internet connection
- **Installable**: Can be installed as a native app
- **Background Sync**: Syncs data when connection is restored
- **Push Notifications**: Real-time notifications

### Installation
1. Open the app in Chrome/Edge
2. Click the install icon in the address bar
3. Follow the installation prompts

## 🔐 Security Features

### Authentication
- JWT-based authentication
- Role-based access control
- Session management with timeout
- Password strength validation

### Security Monitoring
- Login attempt tracking
- Suspicious activity detection
- Input sanitization
- XSS and CSRF protection
- Data encryption for sensitive information

## 📊 Performance Monitoring

### Core Web Vitals
- First Contentful Paint (FCP)
- Largest Contentful Paint (LCP)
- First Input Delay (FID)
- Cumulative Layout Shift (CLS)

### Performance Features
- Virtual scrolling for large datasets
- Lazy loading of components
- Image optimization
- Bundle splitting
- Service worker caching

## 🎨 UI Components

### Available Components
- **DataTable**: Sortable, filterable data tables
- **Charts**: Bar, line, pie, and area charts
- **Form**: Advanced form with validation
- **Modal**: Flexible modal system
- **Search**: Global search with autocomplete
- **Filter**: Advanced filtering system
- **Upload**: Drag-and-drop file upload
- **Notifications**: Toast notifications
- **Loading**: Professional loading states

### Customization
- Theme system with dark/light modes
- Configurable color palette
- Responsive breakpoints
- Animation settings

## 🌐 Internationalization

The application supports multiple languages:
- French (default)
- English
- Arabic (RTL support)

Add new languages by creating translation files in `src/locales/`.

## 🧪 Testing

### Running Tests
```bash
# Run unit tests
npm run test

# Run tests with coverage
npm run test:coverage

# Run E2E tests
npm run test:e2e
```

### Test Structure
- Unit tests for components and hooks
- Integration tests for API endpoints
- E2E tests for user workflows
- Performance tests for critical paths

## 📦 Build & Deployment

### Production Build
```bash
npm run build
```

The build will be optimized for production with:
- Minified JavaScript and CSS
- Tree shaking for unused code
- Asset optimization
- Source maps for debugging

### Deployment

For the supported production setup, deploy the contents of `dist/` to the main domain document root on cPanel and keep the API on `backend.<domain>`.

See `DEPLOYMENT.md` for the cPanel-specific flow.

## 🔧 Development

### Code Quality
- ESLint for code linting
- Prettier for code formatting
- TypeScript for type safety
- Husky for pre-commit hooks

### Contributing
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

### Code Style
- Use TypeScript for all new code
- Follow existing naming conventions
- Add comments for complex logic
- Write tests for new features

## 🐛 Troubleshooting

### Common Issues

#### Build Errors
```bash
# Clear cache
npm run build --reset-cache

# Delete node_modules and reinstall
rm -rf node_modules package-lock.json
npm install
```

#### WebSocket Connection Issues
- Check backend is running
- Verify WebSocket URL in environment variables
- Check network connectivity

#### Performance Issues
- Check browser console for errors
- Monitor network requests
- Use performance profiling tools

### Debug Mode
Enable debug mode by setting:
```env
VITE_DEBUG=true
```

## 📚 API Documentation

### Authentication Endpoints
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Get current user

### Data Endpoints
- `GET /api/users` - Get users list
- `POST /api/users` - Create user
- `PUT /api/users/:id` - Update user
- `DELETE /api/users/:id` - Delete user

### WebSocket Events
- `notification` - Real-time notifications
- `data_update` - Live data updates
- `presence` - User presence updates
- `chat` - Chat messages

## 🎯 Roadmap

### Upcoming Features
- [ ] Advanced analytics dashboard
- [ ] Mobile app development
- [ ] AI-powered recommendations
- [ ] Advanced reporting system
- [ ] Multi-tenant support

### Version History
- **v1.0.0** - Initial release with core functionality
- **v1.1.0** - Added PWA capabilities
- **v1.2.0** - Enhanced security features
- **v1.3.0** - Performance optimizations

## 📞 Support

For support and questions:
- Create an issue on GitHub
- Check the documentation
- Review the FAQ section

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🙏 Acknowledgments

- React team for the amazing framework
- Tailwind CSS for the utility-first CSS framework
- All contributors and testers
- The open-source community

---

**Built with ❤️ for the StageHub platform**
