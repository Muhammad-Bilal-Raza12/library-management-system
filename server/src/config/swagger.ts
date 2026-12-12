export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Alder & Oak Municipal Library — LMS REST API',
    version: '1.0.0',
    description:
      'REST API for the Library Management System covering authentication, catalog, physical copies, circulation transactions, reservations, fines, notifications, reports, and administration.',
  },
  servers: [{ url: '/api', description: 'API Base Path' }],
  tags: [
    { name: 'Health', description: 'Service health check' },
    { name: 'Auth', description: 'Registration, login, cookie refresh, logout, and password reset' },
    { name: 'Profile', description: 'Authenticated member profile and active loans' },
    { name: 'Catalog', description: 'Book titles, search, filtering, and physical copies' },
    { name: 'Categories', description: 'Hierarchical subject categories' },
    { name: 'Circulation', description: 'Transactional issue, return, and renewal endpoints' },
    { name: 'Reservations', description: 'FIFO hold queues, readiness, and cancellation' },
    { name: 'Fines', description: 'Overdue, lost, and damaged fines, payments, and waivers' },
    { name: 'Notifications', description: 'In-app notification feed and read status' },
    { name: 'Members', description: 'Staff member lookup and status management' },
    { name: 'Reports', description: 'Operational reports, CSV exports, and role dashboard counts' },
    { name: 'Admin', description: 'Library policy settings, staff accounts, and audit logs' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'access_token',
      },
    },
    schemas: {
      ErrorEnvelope: {
        type: 'object',
        properties: {
          data: { type: 'object', nullable: true, example: null },
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'VALIDATION_ERROR' },
              message: { type: 'string', example: 'Validation failed.' },
              details: { type: 'array', items: { type: 'object' } },
            },
          },
          pagination: { type: 'object', nullable: true, example: null },
        },
      },
      Pagination: {
        type: 'object',
        properties: {
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          total: { type: 'integer', example: 96 },
          totalPages: { type: 'integer', example: 5 },
        },
      },
      UserSummary: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Amina Siddiqui' },
          email: { type: 'string', format: 'email', example: 'amina.siddiqui@example.org' },
          role: { type: 'string', enum: ['member', 'librarian', 'admin'] },
          status: { type: 'string', enum: ['active', 'suspended'] },
          createdAt: { type: 'string', format: 'date-time' },
          memberProfile: {
            type: 'object',
            nullable: true,
            properties: {
              memberNo: { type: 'string', example: 'MEM-2025-0001' },
              phone: { type: 'string', nullable: true },
              address: { type: 'string', nullable: true },
              joinedOn: { type: 'string', format: 'date-time' },
              membershipExpiry: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'API liveness check',
        responses: { '200': { description: 'Service is healthy' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new library member account',
        responses: {
          '201': { description: 'Member registered and cookies issued' },
          '400': { description: 'Validation error' },
          '409': { description: 'Email already registered' },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate with email and password (rate-limited)',
        responses: {
          '200': { description: 'Authenticated; sets httpOnly access_token and refresh_token cookies' },
          '401': { description: 'Invalid credentials' },
          '429': { description: 'Too many login attempts' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue a fresh access token cookie',
        responses: {
          '200': { description: 'Tokens rotated' },
          '401': { description: 'Missing, expired, or revoked refresh token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token and clear authentication cookies',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request a single-use password reset token via email',
        responses: { '200': { description: 'Generic acknowledgement returned' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password using a valid single-use reset token',
        responses: {
          '200': { description: 'Password updated' },
          '400': { description: 'Invalid or expired reset token' },
        },
      },
    },
    '/me': {
      get: {
        tags: ['Profile'],
        security: [{ cookieAuth: [] }],
        summary: 'Get authenticated user profile and membership status',
        responses: { '200': { description: 'User summary' }, '401': { description: 'Unauthenticated' } },
      },
      patch: {
        tags: ['Profile'],
        security: [{ cookieAuth: [] }],
        summary: 'Update authenticated user name, phone, or address',
        responses: { '200': { description: 'Updated profile' }, '400': { description: 'Validation error' } },
      },
    },
    '/me/loans': {
      get: {
        tags: ['Profile'],
        security: [{ cookieAuth: [] }],
        summary: 'List current and past loans for the signed-in member',
        responses: { '200': { description: 'Member loan list' } },
      },
    },
    '/books': {
      get: {
        tags: ['Catalog'],
        summary: 'Search, filter, sort, and paginate catalog titles',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Title, author, or ISBN search' },
          { name: 'category', in: 'query', schema: { type: 'string' } },
          { name: 'language', in: 'query', schema: { type: 'string' } },
          { name: 'yearFrom', in: 'query', schema: { type: 'integer' } },
          { name: 'yearTo', in: 'query', schema: { type: 'integer' } },
          { name: 'available', in: 'query', schema: { type: 'boolean' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['title', 'newest', 'year_desc', 'year_asc', 'popular'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated catalog titles with copy counts' } },
      },
      post: {
        tags: ['Catalog'],
        security: [{ cookieAuth: [] }],
        summary: 'Create a new book title (librarian/admin)',
        responses: { '201': { description: 'Book created' }, '403': { description: 'Forbidden' }, '409': { description: 'Duplicate ISBN' } },
      },
    },
    '/books/meta': {
      get: {
        tags: ['Catalog'],
        summary: 'Retrieve available languages and publication year range for catalog filters',
        responses: { '200': { description: 'Catalog filter facets' } },
      },
    },
    '/books/{id}': {
      get: {
        tags: ['Catalog'],
        summary: 'Get book detail including every physical copy, shelf location, and reservation queue length',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Book detail with copies' }, '404': { description: 'Book not found' } },
      },
      patch: {
        tags: ['Catalog'],
        security: [{ cookieAuth: [] }],
        summary: 'Update book metadata (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Book updated' }, '404': { description: 'Not found' } },
      },
      delete: {
        tags: ['Catalog'],
        security: [{ cookieAuth: [] }],
        summary: 'Archive or delete a book title (archives automatically if loan history exists)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Archived or deleted' }, '409': { description: 'Active open loans exist' } },
      },
    },
    '/books/{id}/copies': {
      post: {
        tags: ['Catalog'],
        security: [{ cookieAuth: [] }],
        summary: 'Add a physical copy with barcode and shelf location (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '201': { description: 'Copy added' }, '409': { description: 'Duplicate barcode' } },
      },
    },
    '/books/copies/{copyId}': {
      patch: {
        tags: ['Catalog'],
        security: [{ cookieAuth: [] }],
        summary: 'Update copy shelf location, condition, or status (librarian/admin)',
        parameters: [{ name: 'copyId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Copy updated' }, '404': { description: 'Copy not found' } },
      },
    },
    '/categories': {
      get: {
        tags: ['Categories'],
        summary: 'List all library categories with book counts',
        responses: { '200': { description: 'Category list' } },
      },
      post: {
        tags: ['Categories'],
        security: [{ cookieAuth: [] }],
        summary: 'Create a category (admin)',
        responses: { '201': { description: 'Category created' }, '403': { description: 'Admin only' } },
      },
    },
    '/categories/{id}': {
      patch: {
        tags: ['Categories'],
        security: [{ cookieAuth: [] }],
        summary: 'Rename or reparent a category (admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Category updated' } },
      },
      delete: {
        tags: ['Categories'],
        security: [{ cookieAuth: [] }],
        summary: 'Delete an unused category (admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Category deleted' }, '409': { description: 'Category still assigned to books' } },
      },
    },
    '/loans': {
      get: {
        tags: ['Circulation'],
        security: [{ cookieAuth: [] }],
        summary: 'List loans (all loans for staff, own loans for members)',
        responses: { '200': { description: 'Paginated loans' } },
      },
      post: {
        tags: ['Circulation'],
        security: [{ cookieAuth: [] }],
        summary: 'Issue a physical copy to a member inside a database transaction (librarian/admin)',
        responses: {
          '201': { description: 'Loan created and copy marked on_loan' },
          '409': { description: 'Eligibility rule violated (exact reason returned)' },
        },
      },
    },
    '/loans/return-by-barcode': {
      post: {
        tags: ['Circulation'],
        security: [{ cookieAuth: [] }],
        summary: 'Return an open loan by scanning the physical copy barcode (librarian/admin)',
        responses: { '200': { description: 'Copy returned, fine assessed if overdue, next hold promoted if queued' } },
      },
    },
    '/loans/{id}/return': {
      post: {
        tags: ['Circulation'],
        security: [{ cookieAuth: [] }],
        summary: 'Return a specific loan by ID inside a database transaction (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Loan closed' }, '409': { description: 'Already returned' } },
      },
    },
    '/loans/{id}/renew': {
      post: {
        tags: ['Circulation'],
        security: [{ cookieAuth: [] }],
        summary: 'Renew an active loan if within renewal limit, not overdue, and no active holds',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Due date extended' }, '409': { description: 'Renewal blocked with exact reason' } },
      },
    },
    '/reservations': {
      get: {
        tags: ['Reservations'],
        security: [{ cookieAuth: [] }],
        summary: 'List reservations (own for members, all for staff)',
        responses: { '200': { description: 'Reservations list' } },
      },
      post: {
        tags: ['Reservations'],
        security: [{ cookieAuth: [] }],
        summary: 'Place a FIFO reservation on a title when no copies are available',
        responses: { '201': { description: 'Reservation queued' }, '409': { description: 'Copy available or duplicate reservation' } },
      },
    },
    '/reservations/{id}/cancel': {
      post: {
        tags: ['Reservations'],
        security: [{ cookieAuth: [] }],
        summary: 'Cancel a reservation and automatically pass ready holds to the next member in queue',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Reservation cancelled' } },
      },
    },
    '/fines': {
      get: {
        tags: ['Fines'],
        security: [{ cookieAuth: [] }],
        summary: 'List fines (own for members, all for staff) with unpaid totals',
        responses: { '200': { description: 'Fines list' } },
      },
      post: {
        tags: ['Fines'],
        security: [{ cookieAuth: [] }],
        summary: 'Record a manual lost or damaged item fine (librarian/admin)',
        responses: { '201': { description: 'Fine created' } },
      },
    },
    '/fines/{id}/pay': {
      post: {
        tags: ['Fines'],
        security: [{ cookieAuth: [] }],
        summary: 'Mark an unpaid fine as paid (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Fine marked paid' } },
      },
    },
    '/fines/{id}/waive': {
      post: {
        tags: ['Fines'],
        security: [{ cookieAuth: [] }],
        summary: 'Waive an unpaid fine with a mandatory written reason (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Fine waived' }, '400': { description: 'Missing reason' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        security: [{ cookieAuth: [] }],
        summary: 'List in-app notifications and unread count for the authenticated user',
        responses: { '200': { description: 'Notifications list' } },
      },
    },
    '/notifications/read-all': {
      post: {
        tags: ['Notifications'],
        security: [{ cookieAuth: [] }],
        summary: 'Mark all notifications as read',
        responses: { '200': { description: 'All marked read' } },
      },
    },
    '/notifications/{id}/read': {
      post: {
        tags: ['Notifications'],
        security: [{ cookieAuth: [] }],
        summary: 'Mark a single notification as read',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Marked read' } },
      },
    },
    '/members': {
      get: {
        tags: ['Members'],
        security: [{ cookieAuth: [] }],
        summary: 'Search library members by name, email, or member number (librarian/admin)',
        responses: { '200': { description: 'Member directory results' } },
      },
    },
    '/members/{id}/status': {
      patch: {
        tags: ['Members'],
        security: [{ cookieAuth: [] }],
        summary: 'Suspend or reactivate a member account (librarian/admin)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
        responses: { '200': { description: 'Status updated' } },
      },
    },
    '/reports/dashboard': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Live role-specific dashboard counts',
        responses: { '200': { description: 'Dashboard summary metrics' } },
      },
    },
    '/reports/most-borrowed': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Most borrowed titles report (supports ?format=csv)',
        responses: { '200': { description: 'JSON or CSV report' } },
      },
    },
    '/reports/overdue': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Currently overdue loans report (supports ?format=csv)',
        responses: { '200': { description: 'JSON or CSV report' } },
      },
    },
    '/reports/active-members': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Most active borrowing members report (supports ?format=csv)',
        responses: { '200': { description: 'JSON or CSV report' } },
      },
    },
    '/reports/fines-collected': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Fines collected, waived, and outstanding report (supports ?format=csv)',
        responses: { '200': { description: 'JSON or CSV report' } },
      },
    },
    '/reports/inventory-status': {
      get: {
        tags: ['Reports'],
        security: [{ cookieAuth: [] }],
        summary: 'Physical copy inventory breakdown by status (supports ?format=csv)',
        responses: { '200': { description: 'JSON or CSV report' } },
      },
    },
    '/admin/settings': {
      get: {
        tags: ['Admin'],
        security: [{ cookieAuth: [] }],
        summary: 'Get library policy settings',
        responses: { '200': { description: 'Current policy settings' } },
      },
      patch: {
        tags: ['Admin'],
        security: [{ cookieAuth: [] }],
        summary: 'Update library policy settings (admin only)',
        responses: { '200': { description: 'Updated settings' }, '403': { description: 'Admin only' } },
      },
    },
    '/admin/staff': {
      get: {
        tags: ['Admin'],
        security: [{ cookieAuth: [] }],
        summary: 'List librarian and admin accounts (admin only)',
        responses: { '200': { description: 'Staff accounts' } },
      },
      post: {
        tags: ['Admin'],
        security: [{ cookieAuth: [] }],
        summary: 'Create a librarian or admin account (admin only)',
        responses: { '201': { description: 'Staff account created' } },
      },
    },
    '/admin/audit-logs': {
      get: {
        tags: ['Admin'],
        security: [{ cookieAuth: [] }],
        summary: 'Paginated audit log of staff actions (admin only)',
        responses: { '200': { description: 'Audit log entries' } },
      },
    },
  },
};
