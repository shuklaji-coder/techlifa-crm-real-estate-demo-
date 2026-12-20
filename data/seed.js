const crypto = require('crypto');

function hashPassword(password) {
  const salt = 'crm_demo_salt_2026';
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function daysAgoIso(days, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function daysFromNowDate(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function dateStrDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function createInitialData() {
  const employees = [
    {
      id: 'emp-1',
      empCode: 'EMP001',
      name: 'Aarav Mehta',
      email: 'aarav@estatecrm.com',
      passwordHash: hashPassword('demo123'),
      role: 'Sales Manager',
      department: 'Residential & Luxury',
      phone: '+1 (555) 210-4401',
      isAdmin: true,
      avatarColor: '#2563eb'
    },
    {
      id: 'emp-2',
      empCode: 'EMP002',
      name: 'Priya Sharma',
      email: 'priya@estatecrm.com',
      passwordHash: hashPassword('demo123'),
      role: 'Senior Property Advisor',
      department: 'Residential Sales',
      phone: '+1 (555) 210-4402',
      isAdmin: false,
      avatarColor: '#0d9488'
    },
    {
      id: 'emp-3',
      empCode: 'EMP003',
      name: 'Rohan Kapoor',
      email: 'rohan@estatecrm.com',
      passwordHash: hashPassword('demo123'),
      role: 'Property Consultant',
      department: 'Commercial & Plots',
      phone: '+1 (555) 210-4403',
      isAdmin: false,
      avatarColor: '#7c3aed'
    },
    {
      id: 'emp-4',
      empCode: 'EMP004',
      name: 'Neha Verma',
      email: 'neha@estatecrm.com',
      passwordHash: hashPassword('demo123'),
      role: 'Property Consultant',
      department: 'Residential Sales',
      phone: '+1 (555) 210-4404',
      isAdmin: false,
      avatarColor: '#d97706'
    }
  ];

  const clients = [
    // --- ENQUIRY CLIENTS ---
    {
      id: 'cli-101',
      section: 'enquiry',
      name: 'Vikram Malhotra',
      phone: '+1 (555) 891-3011',
      email: 'vikram.m@gmail.com',
      assignedTo: 'emp-2',
      createdBy: 'emp-2',
      createdAt: daysAgoIso(0, 9, 30),
      updatedAt: daysAgoIso(0, 10, 15),
      nextFollowUpDate: daysFromNowDate(1),
      nextFollowUpNote: 'Confirm preferred slot for Skyline Tower walkthrough',
      enquiry: {
        status: 'Qualified',
        propertyType: '3 BHK Apartment',
        budget: '$480K - $580K',
        preferredLocation: 'Downtown Heights',
        requirements: '1,800+ sq.ft, east-facing, 2 covered parking spots, possession within 6 months.',
        source: 'Website'
      },
      followUps: [
        {
          id: 'fu-1',
          date: daysAgoIso(0, 10, 15),
          note: 'Discussed budget and floor preferences. Client prefers 10th floor or above.',
          outcome: 'Interested',
          doneBy: 'emp-2',
          nextDate: daysFromNowDate(1)
        }
      ]
    },
    {
      id: 'cli-102',
      section: 'enquiry',
      name: 'Ananya Deshmukh',
      phone: '+1 (555) 891-3012',
      email: 'ananya.d@outlook.com',
      assignedTo: 'emp-3',
      createdBy: 'emp-1',
      createdAt: daysAgoIso(1, 14, 20),
      updatedAt: daysAgoIso(0, 11, 5),
      nextFollowUpDate: daysFromNowDate(0),
      nextFollowUpNote: 'Send commercial lease yield comparison and call back',
      enquiry: {
        status: 'Contacted',
        propertyType: 'Commercial Office',
        budget: '$750K - $950K',
        preferredLocation: 'Tech Corridor',
        requirements: '3,200 sq.ft bare-shell or semi-furnished office space near metro station.',
        source: 'Property Portal'
      },
      followUps: [
        {
          id: 'fu-2',
          date: daysAgoIso(0, 11, 5),
          note: 'Initial call completed; client evaluating 2 locations in Tech Corridor.',
          outcome: 'Callback Requested',
          doneBy: 'emp-3',
          nextDate: daysFromNowDate(0)
        }
      ]
    },
    {
      id: 'cli-103',
      section: 'enquiry',
      name: 'Siddharth Joshi',
      phone: '+1 (555) 891-3013',
      email: 'sid.joshi@yahoo.com',
      assignedTo: 'emp-4',
      createdBy: 'emp-4',
      createdAt: daysAgoIso(0, 8, 45),
      updatedAt: daysAgoIso(0, 8, 45),
      nextFollowUpDate: daysFromNowDate(0),
      nextFollowUpNote: 'First discovery call for 2 BHK budget options',
      enquiry: {
        status: 'New',
        propertyType: '2 BHK Flat',
        budget: '$280K - $340K',
        preferredLocation: 'Greenfield Suburbs',
        requirements: 'Ready-to-move family apartment close to international schools.',
        source: 'Social Media'
      },
      followUps: []
    },
    {
      id: 'cli-104',
      section: 'enquiry',
      name: 'Meera Nair',
      phone: '+1 (555) 891-3014',
      email: 'meera.nair@corp.io',
      assignedTo: 'emp-1',
      createdBy: 'emp-1',
      createdAt: daysAgoIso(3, 16, 0),
      updatedAt: daysAgoIso(1, 15, 30),
      nextFollowUpDate: daysFromNowDate(2),
      nextFollowUpNote: 'Follow up on loan pre-approval status before visit',
      enquiry: {
        status: 'Site Visit Scheduled',
        propertyType: 'Luxury Villa',
        budget: '$1.1M - $1.4M',
        preferredLocation: 'Lakeview Estates',
        requirements: '4 BHK independent villa with private garden and clubhouse access.',
        source: 'Referral'
      },
      followUps: [
        {
          id: 'fu-3',
          date: daysAgoIso(1, 15, 30),
          note: 'Confirmed interest in Lakeview Phase 2 corner plots.',
          outcome: 'Visit Scheduled',
          doneBy: 'emp-1',
          nextDate: daysFromNowDate(2)
        }
      ]
    },

    // --- DETAILS SHARED CLIENTS ---
    {
      id: 'cli-201',
      section: 'details_shared',
      name: 'Karan Oberoi',
      phone: '+1 (555) 892-4011',
      email: 'karan.oberoi@gmail.com',
      assignedTo: 'emp-2',
      createdBy: 'emp-2',
      createdAt: daysAgoIso(4, 11, 0),
      updatedAt: daysAgoIso(1, 13, 20),
      nextFollowUpDate: daysFromNowDate(0),
      nextFollowUpNote: 'Call to review payment plan options shared via email',
      enquiry: {
        status: 'Qualified',
        propertyType: '3 BHK Apartment',
        budget: '$520K - $620K',
        preferredLocation: 'Downtown Heights',
        requirements: 'Corner unit with balcony view.',
        source: 'Website'
      },
      detailsShared: {
        sharedItems: 'E-Brochure, 3 BHK Floor Plans, Construction-Linked Payment Plan',
        sharedChannel: 'WhatsApp',
        sharedDate: daysAgoIso(2, 16, 15),
        sharedBy: 'emp-2',
        clientResponse: 'Positive / Interested',
        responseNotes: 'Liked the 1,950 sq.ft layout; discussing family visit for Saturday.'
      },
      followUps: [
        {
          id: 'fu-4',
          date: daysAgoIso(1, 13, 20),
          note: 'Client reviewed floor plan and asked for sample flat video.',
          outcome: 'Positive',
          doneBy: 'emp-2',
          nextDate: daysFromNowDate(0)
        }
      ]
    },
    {
      id: 'cli-202',
      section: 'details_shared',
      name: 'Rajeshwari Iyer',
      phone: '+1 (555) 892-4012',
      email: 'rajeshwari.iyer@techmail.com',
      assignedTo: 'emp-3',
      createdBy: 'emp-3',
      createdAt: daysAgoIso(6, 10, 0),
      updatedAt: daysAgoIso(1, 17, 10),
      nextFollowUpDate: daysFromNowDate(1),
      nextFollowUpNote: 'Send revised ROI projection sheet for corner plot',
      enquiry: {
        status: 'Qualified',
        propertyType: 'Plot / Land',
        budget: '$400K - $500K',
        preferredLocation: 'North Ridge',
        requirements: 'Gated residential plot 300-400 sq.yds.',
        source: 'Referral'
      },
      detailsShared: {
        sharedItems: 'Master Layout Map, Plot Availability Sheet, Pricing Schedule',
        sharedChannel: 'Email',
        sharedDate: daysAgoIso(3, 12, 40),
        sharedBy: 'emp-3',
        clientResponse: 'Requested Revision',
        responseNotes: 'Asked for alternate plots facing park with lower PLC charges.'
      },
      followUps: [
        {
          id: 'fu-5',
          date: daysAgoIso(1, 17, 10),
          note: 'Shortlisted Plot #42 and #45; shared park-facing options.',
          outcome: 'Reviewing',
          doneBy: 'emp-3',
          nextDate: daysFromNowDate(1)
        }
      ]
    },
    {
      id: 'cli-203',
      section: 'details_shared',
      name: 'Devansh Kulkarni',
      phone: '+1 (555) 892-4013',
      email: 'devansh.k@gmail.com',
      assignedTo: 'emp-4',
      createdBy: 'emp-4',
      createdAt: daysAgoIso(5, 15, 30),
      updatedAt: daysAgoIso(2, 11, 45),
      nextFollowUpDate: daysFromNowDate(2),
      nextFollowUpNote: 'Check if client has finished comparing competitor quote',
      enquiry: {
        status: 'Contacted',
        propertyType: '2 BHK Flat',
        budget: '$310K - $375K',
        preferredLocation: 'Greenfield Suburbs',
        requirements: '2 BHK with study nook and EV charging.',
        source: 'Walk-in'
      },
      detailsShared: {
        sharedItems: 'Project Deck, Virtual Tour Link, All-Inclusive Cost Sheet',
        sharedChannel: 'Email',
        sharedDate: daysAgoIso(2, 11, 45),
        sharedBy: 'emp-4',
        clientResponse: 'Reviewing',
        responseNotes: 'Comparing total cost with nearby Emerald Park project.'
      },
      followUps: [
        {
          id: 'fu-6',
          date: daysAgoIso(2, 11, 45),
          note: 'Shared cost breakdown including stamp duty estimate.',
          outcome: 'Reviewing',
          doneBy: 'emp-4',
          nextDate: daysFromNowDate(2)
        }
      ]
    },

    // --- VISITED CLIENTS ---
    {
      id: 'cli-301',
      section: 'visited',
      name: 'Nikhil & Shreya Bhatia',
      phone: '+1 (555) 893-5011',
      email: 'bhatia.family@gmail.com',
      assignedTo: 'emp-2',
      createdBy: 'emp-1',
      createdAt: daysAgoIso(10, 10, 0),
      updatedAt: daysAgoIso(0, 12, 10),
      nextFollowUpDate: daysFromNowDate(1),
      nextFollowUpNote: 'Prepare final discount approval and booking token form',
      enquiry: {
        status: 'Qualified',
        propertyType: '3 BHK Apartment',
        budget: '$550K - $650K',
        preferredLocation: 'Downtown Heights',
        requirements: 'High-floor 3 BHK ready for interior work.',
        source: 'Walk-in'
      },
      detailsShared: {
        sharedItems: 'Unit 1402 Floor Plan, Final Quote Sheet',
        sharedChannel: 'In-Person',
        sharedDate: daysAgoIso(2, 15, 0),
        sharedBy: 'emp-2',
        clientResponse: 'Positive / Interested',
        responseNotes: 'Loved sample flat interiors.'
      },
      visited: {
        visitDate: daysAgoIso(1, 16, 0),
        propertyVisited: 'Skyline Residences - Tower B (Unit 1402)',
        visitLocation: 'Downtown Heights',
        visitedBy: 'emp-2',
        visitOutcome: 'Negotiating',
        visitNotes: 'Visited with parents. Very satisfied with sunlight and clubhouse. Requesting 3% early-closure waiver.',
        rating: 5
      },
      followUps: [
        {
          id: 'fu-7',
          date: daysAgoIso(0, 12, 10),
          note: 'Spoke with sales manager for 2.5% waiver approval; client agreed to review final offer tomorrow.',
          outcome: 'Negotiating',
          doneBy: 'emp-2',
          nextDate: daysFromNowDate(1)
        }
      ]
    },
    {
      id: 'cli-302',
      section: 'visited',
      name: 'Arjun Sengupta',
      phone: '+1 (555) 893-5012',
      email: 'arjun.sengupta@finvest.com',
      assignedTo: 'emp-1',
      createdBy: 'emp-1',
      createdAt: daysAgoIso(12, 9, 15),
      updatedAt: daysAgoIso(2, 18, 0),
      nextFollowUpDate: daysFromNowDate(3),
      nextFollowUpNote: 'Coordinate legal title verification with client advocate',
      enquiry: {
        status: 'Qualified',
        propertyType: 'Luxury Villa',
        budget: '$1.2M - $1.5M',
        preferredLocation: 'Lakeview Estates',
        requirements: 'Waterfront facing villa.',
        source: 'Referral'
      },
      visited: {
        visitDate: daysAgoIso(3, 11, 30),
        propertyVisited: 'Lakeview Estates - Villa #18',
        visitLocation: 'Lakeview Estates',
        visitedBy: 'emp-1',
        visitOutcome: 'Highly Interested',
        visitNotes: 'Personal guided tour completed. Client appreciated private deck and smart-home automation.',
        rating: 5
      },
      followUps: [
        {
          id: 'fu-8',
          date: daysAgoIso(2, 18, 0),
          note: 'Shared RERA & title deed copies for legal check.',
          outcome: 'Positive',
          doneBy: 'emp-1',
          nextDate: daysFromNowDate(3)
        }
      ]
    },
    {
      id: 'cli-303',
      section: 'visited',
      name: 'Pooja Chawla',
      phone: '+1 (555) 893-5013',
      email: 'pooja.chawla@design.co',
      assignedTo: 'emp-3',
      createdBy: 'emp-3',
      createdAt: daysAgoIso(8, 12, 0),
      updatedAt: daysAgoIso(1, 14, 40),
      nextFollowUpDate: daysFromNowDate(2),
      nextFollowUpNote: 'Follow up with alternate corner unit inspection',
      enquiry: {
        status: 'Qualified',
        propertyType: 'Commercial Office',
        budget: '$650K - $800K',
        preferredLocation: 'Tech Corridor',
        requirements: 'Boutique studio office with high ceiling.',
        source: 'Property Portal'
      },
      visited: {
        visitDate: daysAgoIso(2, 14, 0),
        propertyVisited: 'Apex Business Hub - Suite 504',
        visitLocation: 'Tech Corridor',
        visitedBy: 'emp-3',
        visitOutcome: 'Follow-up Required',
        visitNotes: 'Liked the building facade and lobby, wants slightly larger pantry area.',
        rating: 4
      },
      followUps: [
        {
          id: 'fu-9',
          date: daysAgoIso(1, 14, 40),
          note: 'Proposed combining Suite 504 and 505A.',
          outcome: 'Reviewing',
          doneBy: 'emp-3',
          nextDate: daysFromNowDate(2)
        }
      ]
    },
    {
      id: 'cli-304',
      section: 'visited',
      name: 'Harishankar Menon',
      phone: '+1 (555) 893-5014',
      email: 'h.menon@globalbank.com',
      assignedTo: 'emp-4',
      createdBy: 'emp-4',
      createdAt: daysAgoIso(14, 10, 30),
      updatedAt: daysAgoIso(1, 16, 20),
      nextFollowUpDate: daysFromNowDate(4),
      nextFollowUpNote: 'Collect second installment cheque & handover welcome kit',
      enquiry: {
        status: 'Qualified',
        propertyType: '2 BHK Flat',
        budget: '$320K - $360K',
        preferredLocation: 'Greenfield Suburbs',
        requirements: 'Low-floor apartment for senior parents.',
        source: 'Walk-in'
      },
      visited: {
        visitDate: daysAgoIso(4, 15, 30),
        propertyVisited: 'Verdant Park - Block A (Unit 203)',
        visitLocation: 'Greenfield Suburbs',
        visitedBy: 'emp-4',
        visitOutcome: 'Booked / Closed',
        visitNotes: 'Site visit went smoothly; client booked Unit 203 on the spot.',
        rating: 5
      },
      followUps: [
        {
          id: 'fu-10',
          date: daysAgoIso(1, 16, 20),
          note: 'Booking receipt issued and welcome call completed.',
          outcome: 'Closed Won',
          doneBy: 'emp-4',
          nextDate: daysFromNowDate(4)
        }
      ]
    }
  ];

  const attendance = [
    // Historical records for past few days
    {
      id: 'att-1',
      employeeId: 'emp-1',
      date: dateStrDaysAgo(2),
      loginTime: daysAgoIso(2, 9, 5),
      logoutTime: daysAgoIso(2, 18, 15),
      durationSeconds: 33000,
      status: 'Completed',
      notes: 'Full day shift'
    },
    {
      id: 'att-2',
      employeeId: 'emp-2',
      date: dateStrDaysAgo(2),
      loginTime: daysAgoIso(2, 9, 15),
      logoutTime: daysAgoIso(2, 18, 40),
      durationSeconds: 33900,
      status: 'Completed',
      notes: 'Client visits + office'
    },
    {
      id: 'att-3',
      employeeId: 'emp-3',
      date: dateStrDaysAgo(2),
      loginTime: daysAgoIso(2, 9, 30),
      logoutTime: daysAgoIso(2, 17, 50),
      durationSeconds: 30000,
      status: 'Completed',
      notes: 'Full day shift'
    },
    {
      id: 'att-4',
      employeeId: 'emp-4',
      date: dateStrDaysAgo(2),
      loginTime: daysAgoIso(2, 9, 20),
      logoutTime: daysAgoIso(2, 18, 5),
      durationSeconds: 31500,
      status: 'Completed',
      notes: 'Full day shift'
    },
    {
      id: 'att-5',
      employeeId: 'emp-1',
      date: dateStrDaysAgo(1),
      loginTime: daysAgoIso(1, 9, 0),
      logoutTime: daysAgoIso(1, 18, 30),
      durationSeconds: 34200,
      status: 'Completed',
      notes: 'Villa site tour + team review'
    },
    {
      id: 'att-6',
      employeeId: 'emp-2',
      date: dateStrDaysAgo(1),
      loginTime: daysAgoIso(1, 9, 10),
      logoutTime: daysAgoIso(1, 18, 50),
      durationSeconds: 34800,
      status: 'Completed',
      notes: 'Tower B client walkthrough'
    },
    {
      id: 'att-7',
      employeeId: 'emp-3',
      date: dateStrDaysAgo(1),
      loginTime: daysAgoIso(1, 9, 25),
      logoutTime: daysAgoIso(1, 18, 10),
      durationSeconds: 31500,
      status: 'Completed',
      notes: 'Commercial follow-ups'
    },
    {
      id: 'att-8',
      employeeId: 'emp-4',
      date: dateStrDaysAgo(1),
      loginTime: daysAgoIso(1, 9, 40),
      logoutTime: daysAgoIso(1, 17, 55),
      durationSeconds: 29700,
      status: 'Completed',
      notes: 'Booking paperwork'
    }
  ];

  const calls = [
    {
      id: 'call-1',
      clientId: 'cli-101',
      clientName: 'Vikram Malhotra',
      clientPhone: '+1 (555) 891-3011',
      clientSection: 'enquiry',
      employeeId: 'emp-2',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 385,
      timestamp: daysAgoIso(0, 10, 10),
      notes: 'Qualified 3 BHK requirement and floor preference.'
    },
    {
      id: 'call-2',
      clientId: 'cli-201',
      clientName: 'Karan Oberoi',
      clientPhone: '+1 (555) 892-4011',
      clientSection: 'details_shared',
      employeeId: 'emp-2',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 290,
      timestamp: daysAgoIso(1, 13, 15),
      notes: 'Reviewed payment plan and floor plan.'
    },
    {
      id: 'call-3',
      clientId: 'cli-301',
      clientName: 'Nikhil & Shreya Bhatia',
      clientPhone: '+1 (555) 893-5011',
      clientSection: 'visited',
      employeeId: 'emp-2',
      direction: 'Inbound',
      status: 'Connected',
      durationSeconds: 420,
      timestamp: daysAgoIso(0, 12, 5),
      notes: 'Discussed waiver approval and booking timeline.'
    },
    {
      id: 'call-4',
      clientId: 'cli-102',
      clientName: 'Ananya Deshmukh',
      clientPhone: '+1 (555) 891-3012',
      clientSection: 'enquiry',
      employeeId: 'emp-3',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 310,
      timestamp: daysAgoIso(0, 11, 0),
      notes: 'Explained Tech Corridor office specs.'
    },
    {
      id: 'call-5',
      clientId: 'cli-202',
      clientName: 'Rajeshwari Iyer',
      clientPhone: '+1 (555) 892-4012',
      clientSection: 'details_shared',
      employeeId: 'emp-3',
      direction: 'Outbound',
      status: 'No Answer',
      durationSeconds: 28,
      timestamp: daysAgoIso(1, 11, 20),
      notes: 'Left message regarding park-facing plots.'
    },
    {
      id: 'call-6',
      clientId: 'cli-303',
      clientName: 'Pooja Chawla',
      clientPhone: '+1 (555) 893-5013',
      clientSection: 'visited',
      employeeId: 'emp-3',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 245,
      timestamp: daysAgoIso(1, 14, 35),
      notes: 'Proposed combined Suite 504+505A.'
    },
    {
      id: 'call-7',
      clientId: 'cli-104',
      clientName: 'Meera Nair',
      clientPhone: '+1 (555) 891-3014',
      clientSection: 'enquiry',
      employeeId: 'emp-1',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 460,
      timestamp: daysAgoIso(1, 15, 25),
      notes: 'Confirmed Lakeview Estates site visit date.'
    },
    {
      id: 'call-8',
      clientId: 'cli-302',
      clientName: 'Arjun Sengupta',
      clientPhone: '+1 (555) 893-5012',
      clientSection: 'visited',
      employeeId: 'emp-1',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 510,
      timestamp: daysAgoIso(2, 17, 50),
      notes: 'Shared legal documents and timeline.'
    },
    {
      id: 'call-9',
      clientId: 'cli-203',
      clientName: 'Devansh Kulkarni',
      clientPhone: '+1 (555) 892-4013',
      clientSection: 'details_shared',
      employeeId: 'emp-4',
      direction: 'Outbound',
      status: 'Callback Requested',
      durationSeconds: 135,
      timestamp: daysAgoIso(2, 11, 40),
      notes: 'Requested callback after weekend family discussion.'
    },
    {
      id: 'call-10',
      clientId: 'cli-304',
      clientName: 'Harishankar Menon',
      clientPhone: '+1 (555) 893-5014',
      clientSection: 'visited',
      employeeId: 'emp-4',
      direction: 'Outbound',
      status: 'Connected',
      durationSeconds: 270,
      timestamp: daysAgoIso(1, 16, 15),
      notes: 'Confirmed booking receipt and next payment milestone.'
    },
    {
      id: 'call-11',
      clientId: 'cli-103',
      clientName: 'Siddharth Joshi',
      clientPhone: '+1 (555) 891-3013',
      clientSection: 'enquiry',
      employeeId: 'emp-4',
      direction: 'Outbound',
      status: 'Busy',
      durationSeconds: 18,
      timestamp: daysAgoIso(0, 9, 45),
      notes: 'Line busy; scheduled follow-up for afternoon.'
    }
  ];

  return {
    employees,
    clients,
    attendance,
    calls,
    sessions: []
  };
}

module.exports = { createInitialData, hashPassword };
