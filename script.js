/*
 * Main client-side logic for the VAIBWORK billing and quotation management
 * application. This script persists all data in the browser's localStorage
 * under a single key, meaning the application will remember customers,
 * invoices, quotations and meetings between sessions. All UI updates are
 * performed via JavaScript: rendering tables, handling forms, computing
 * totals, and drawing the sales chart on the dashboard.
 */

(() => {
    const storageKey = 'vaibworkData';
    /**
     * Load persisted data from localStorage or initialise a fresh structure.
     */
    function loadData() {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
            try {
                return JSON.parse(raw);
            } catch (e) {
                console.error('Failed to parse stored data:', e);
            }
        }
        return { customers: [], invoices: [], quotes: [], meetings: [] };
    }
    /**
     * Save current data back into localStorage.
     */
    function saveData() {
        localStorage.setItem(storageKey, JSON.stringify(data));
    }
    let data = loadData();

    /**
     * Show a specific section by id and hide the others. Also update the
     * navigation highlighting to reflect the current view.
     * @param {string} sectionName The name corresponding to the data-section attribute
     */
    function showSection(sectionName) {
        document.querySelectorAll('main > section').forEach(sec => {
            sec.classList.remove('active');
        });
        const target = document.getElementById(sectionName + '-section');
        if (target) target.classList.add('active');
    }

    /**
     * Helper to generate a unique id for records.
     */
    function generateId(prefix) {
        return prefix + Date.now().toString(36) + Math.random().toString(36).substr(2, 5);
    }

    /**
     * Convert a number into words in a simplified Indian numbering format.
     * Handles numbers up to crores. This is used for the invoice display as
     * well as updating totals within the form when needed.
     * @param {number} num The integer part of the amount
     */
    function numberToWords(num) {
        const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
                   'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen',
                   'Eighteen', 'Nineteen'];
        const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        function twoDigit(n) {
            if (n < 20) return a[n];
            return b[Math.floor(n/10)] + (n%10 ? ' ' + a[n%10] : '');
        }
        function threeDigit(n) {
            const hundred = Math.floor(n/100);
            const rest = n % 100;
            let str = '';
            if (hundred) str += a[hundred] + ' Hundred';
            if (rest) str += (str ? ' ' : '') + twoDigit(rest);
            return str;
        }
        if (num === 0) return 'Zero';
        const units = ['Crore','Lakh','Thousand',''];
        const divisors = [10000000, 100000, 1000, 1];
        let result = '';
        for (let i = 0; i < units.length; i++) {
            const d = Math.floor(num / divisors[i]);
            num = num % divisors[i];
            if (d) {
                result += (result ? ' ' : '') + (d < 100 ? twoDigit(d) : threeDigit(d)) + ' ' + units[i];
            }
        }
        return result.trim();
    }

    /**
     * Render the summary cards and sales chart on the dashboard.
     */
    function renderDashboard() {
        const summaryContainer = document.getElementById('dashboard-summary');
        summaryContainer.innerHTML = '';
        const cards = [
            { label: 'Customers', value: data.customers.length },
            { label: 'Invoices', value: data.invoices.length },
            { label: 'Quotations', value: data.quotes.length },
            { label: 'Meetings', value: data.meetings.length }
        ];
        cards.forEach(c => {
            const div = document.createElement('div');
            div.className = 'summary-card';
            div.innerHTML = `<h3>${c.value}</h3><p>${c.label}</p>`;
            summaryContainer.appendChild(div);
        });
        // Compute monthly sales totals for the last 12 months (invoices only)
        const now = new Date();
        const monthLabels = [];
        const monthValues = [];
        for (let i = 11; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
            const label = d.toLocaleString('default', { month: 'short', year: 'numeric' });
            monthLabels.push(label);
            monthValues.push(0);
        }
        data.invoices.forEach(inv => {
            const idxDate = new Date(inv.date);
            // Determine index of this invoice month in labels array
            for (let i = 0; i < 12; i++) {
                const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
                if (idxDate.getFullYear() === d.getFullYear() && idxDate.getMonth() === d.getMonth()) {
                    monthValues[i] += inv.total || 0;
                }
            }
        });
        // Draw simple bar chart
        const canvas = document.getElementById('salesChart');
        const ctx = canvas.getContext('2d');
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        // Chart dimensions
        const chartHeight = canvas.height - 40; // leaving space for axes
        const chartWidth  = canvas.width - 40;
        const barWidth = chartWidth / monthValues.length * 0.6;
        const maxVal = Math.max(...monthValues, 10);
        const xOffset = 40;
        const yOffset = canvas.height - 20;
        // Draw axes
        ctx.strokeStyle = '#555';
        ctx.beginPath();
        ctx.moveTo(xOffset, 10);
        ctx.lineTo(xOffset, yOffset);
        ctx.lineTo(canvas.width - 10, yOffset);
        ctx.stroke();
        // Draw bars
        monthValues.forEach((val, idx) => {
            const barHeight = (val / maxVal) * (chartHeight - 20);
            const x = xOffset + idx * (chartWidth / monthValues.length) + (chartWidth/ monthValues.length - barWidth)/2;
            const y = yOffset - barHeight;
            ctx.fillStyle = '#007bff';
            ctx.fillRect(x, y, barWidth, barHeight);
            // label value
            ctx.fillStyle = '#333';
            ctx.font = '10px Arial';
            ctx.textAlign = 'center';
            ctx.fillText(val.toFixed(0), x + barWidth/2, y - 3);
            // label month
            ctx.fillText(monthLabels[idx], x + barWidth/2, yOffset + 12);
        });
    }

    /**
     * Render the customers table and attach action handlers.
     */
    function renderCustomers() {
        const tbody = document.querySelector('#customersTable tbody');
        tbody.innerHTML = '';
        data.customers.forEach(cust => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${cust.name}</td>
                <td>${cust.company_name || ''}</td>
                <td>${cust.email}</td>
                <td>${cust.phone}</td>
                <td>${cust.gst_no}</td>
                <td>
                    <button class="small-btn edit-cust" data-id="${cust.id}">Edit</button>
                    <button class="small-btn delete-cust" data-id="${cust.id}">Delete</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
        // Action buttons
        tbody.querySelectorAll('.edit-cust').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                openCustomerForm(id);
            });
        });
        tbody.querySelectorAll('.delete-cust').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                if (confirm('Are you sure you want to remove this customer?')) {
                    data.customers = data.customers.filter(c => c.id !== id);
                    saveData();
                    renderCustomers();
                    renderInvoices();
                    renderQuotes();
                    renderDashboard();
                }
            });
        });
    }

    /**
     * Render the invoices list. Each row includes actions for viewing,
     * editing, deleting and marking the work as complete.
     */
    function renderInvoices() {
        const tbody = document.querySelector('#invoicesTable tbody');
        tbody.innerHTML = '';
        data.invoices.forEach(inv => {
            const cust = data.customers.find(c => c.id === inv.customer_id) || {};
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${inv.number}</td>
                <td>${cust.name || ''}</td>
                <td>${inv.date}</td>
                <td>${inv.due_date}</td>
                <td>${inv.total.toFixed(2)}</td>
                <td><span class="status-badge ${inv.work_completed ? 'status-complete' : 'status-pending'}">${inv.work_completed ? 'Completed' : 'Pending'}</span></td>
                <td>
                    <button class="small-btn view-inv" data-id="${inv.id}">View</button>
                    <button class="small-btn edit-inv" data-id="${inv.id}">Edit</button>
                    <button class="small-btn delete-inv" data-id="${inv.id}">Delete</button>
                    <button class="small-btn mark-complete" data-id="${inv.id}">${inv.work_completed ? 'Undo' : 'Complete'}</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
        tbody.querySelectorAll('.view-inv').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                window.open(`invoice.html?id=${id}`, '_blank');
            });
        });
        tbody.querySelectorAll('.edit-inv').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                openInvoiceForm('invoice', id);
            });
        });
        tbody.querySelectorAll('.delete-inv').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                if (confirm('Delete this invoice?')) {
                    data.invoices = data.invoices.filter(i => i.id !== id);
                    saveData();
                    renderInvoices();
                    renderDashboard();
                }
            });
        });
        tbody.querySelectorAll('.mark-complete').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                const inv = data.invoices.find(i => i.id === id);
                if (inv) {
                    inv.work_completed = !inv.work_completed;
                    saveData();
                    renderInvoices();
                }
            });
        });
    }

    /**
     * Render the quotations list.
     */
    function renderQuotes() {
        const tbody = document.querySelector('#quotesTable tbody');
        tbody.innerHTML = '';
        data.quotes.forEach(q => {
            const cust = data.customers.find(c => c.id === q.customer_id) || {};
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${q.number}</td>
                <td>${cust.name || ''}</td>
                <td>${q.date}</td>
                <td>${q.due_date}</td>
                <td>${q.total.toFixed(2)}</td>
                <td><span class="status-badge ${q.work_completed ? 'status-complete' : 'status-pending'}">${q.work_completed ? 'Accepted' : 'Pending'}</span></td>
                <td>
                    <button class="small-btn view-quote" data-id="${q.id}">View</button>
                    <button class="small-btn edit-quote" data-id="${q.id}">Edit</button>
                    <button class="small-btn delete-quote" data-id="${q.id}">Delete</button>
                    <button class="small-btn mark-quote" data-id="${q.id}">${q.work_completed ? 'Undo' : 'Accept'}</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
        tbody.querySelectorAll('.view-quote').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                window.open(`invoice.html?id=${id}`, '_blank');
            });
        });
        tbody.querySelectorAll('.edit-quote').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                openInvoiceForm('quote', id);
            });
        });
        tbody.querySelectorAll('.delete-quote').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                if (confirm('Delete this quotation?')) {
                    data.quotes = data.quotes.filter(q => q.id !== id);
                    saveData();
                    renderQuotes();
                    renderDashboard();
                }
            });
        });
        tbody.querySelectorAll('.mark-quote').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                const q = data.quotes.find(q => q.id === id);
                if (q) {
                    q.work_completed = !q.work_completed;
                    saveData();
                    renderQuotes();
                }
            });
        });
    }

    /**
     * Render meetings table.
     */
    function renderMeetings() {
        const tbody = document.querySelector('#meetingsTable tbody');
        tbody.innerHTML = '';
        data.meetings.forEach(meet => {
            const cust = data.customers.find(c => c.id === meet.customer_id) || {};
            const tr = document.createElement('tr');
            const dt = new Date(meet.datetime);
            tr.innerHTML = `
                <td>${cust.name || ''}</td>
                <td>${dt.toLocaleString('en-IN')}</td>
                <td>${meet.description}</td>
                <td>
                    <button class="small-btn edit-meet" data-id="${meet.id}">Edit</button>
                    <button class="small-btn delete-meet" data-id="${meet.id}">Delete</button>
                </td>
            `;
            tbody.appendChild(tr);
        });
        tbody.querySelectorAll('.edit-meet').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                openMeetingForm(id);
            });
        });
        tbody.querySelectorAll('.delete-meet').forEach(btn => {
            btn.addEventListener('click', e => {
                const id = e.target.dataset.id;
                if (confirm('Delete this meeting?')) {
                    data.meetings = data.meetings.filter(m => m.id !== id);
                    saveData();
                    renderMeetings();
                }
            });
        });
    }

    /**
     * Display the customer form for creating or editing a customer. When id
     * is supplied the form is pre-filled with existing data. The form is
     * inserted into customerFormContainer and attaches submit handlers.
     */
    function openCustomerForm(id) {
        const container = document.getElementById('customerFormContainer');
        container.style.display = 'block';
        const existing = id ? data.customers.find(c => c.id === id) : null;
        const formHtml = `
            <form id="customerForm">
                <input type="hidden" name="id" value="${existing ? existing.id : ''}">
                <div class="form-row">
                    <label for="custName">Name</label>
                    <input type="text" id="custName" name="name" value="${existing ? existing.name : ''}" required>
                </div>
                <div class="form-row">
                    <label for="custCompany">Company</label>
                    <input type="text" id="custCompany" name="company" value="${existing ? existing.company_name || '' : ''}">
                </div>
                <div class="form-row">
                    <label for="custEmail">Email</label>
                    <input type="email" id="custEmail" name="email" value="${existing ? existing.email : ''}">
                </div>
                <div class="form-row">
                    <label for="custPhone">Phone</label>
                    <input type="tel" id="custPhone" name="phone" value="${existing ? existing.phone : ''}">
                </div>
                <div class="form-row">
                    <label for="custGST">GST No.</label>
                    <input type="text" id="custGST" name="gst" value="${existing ? existing.gst_no : ''}">
                </div>
                <div class="full-row">
                    <label for="custAddress">Address</label>
                    <textarea id="custAddress" name="address" required>${existing ? existing.address : ''}</textarea>
                </div>
                <div class="form-actions">
                    <button type="submit" class="primary-btn">Save</button>
                    <button type="button" class="primary-btn" id="cancelCustForm">Cancel</button>
                </div>
            </form>`;
        container.innerHTML = formHtml;
        // Cancel button
        document.getElementById('cancelCustForm').addEventListener('click', () => {
            container.style.display = 'none';
            container.innerHTML = '';
        });
        const form = document.getElementById('customerForm');
        form.addEventListener('submit', e => {
            e.preventDefault();
            const formData = new FormData(form);
            const custObj = {
                id: formData.get('id') || generateId('c'),
                name: formData.get('name').trim(),
                company_name: formData.get('company').trim(),
                email: formData.get('email').trim(),
                phone: formData.get('phone').trim(),
                gst_no: formData.get('gst').trim(),
                address: formData.get('address').trim()
            };
            if (formData.get('id')) {
                // update
                const idx = data.customers.findIndex(c => c.id === custObj.id);
                if (idx > -1) data.customers[idx] = custObj;
            } else {
                data.customers.push(custObj);
            }
            saveData();
            renderCustomers();
            renderInvoices();
            renderQuotes();
            renderMeetings();
            renderDashboard();
            container.style.display = 'none';
            container.innerHTML = '';
        });
    }

    /**
     * Display the invoice or quotation form. When an id is provided the
     * existing record is loaded, otherwise a new record is created. The type
     * argument should be either 'invoice' or 'quote'.
     */
    function openInvoiceForm(type, id) {
        const isQuote = type === 'quote';
        const containerId = isQuote ? 'quoteFormContainer' : 'invoiceFormContainer';
        const container = document.getElementById(containerId);
        container.style.display = 'block';
        const existing = id ? (isQuote ? data.quotes.find(q => q.id === id) : data.invoices.find(i => i.id === id)) : null;
        // Build customer options
        let custOptions = '<option value="">Select customer</option>';
        data.customers.forEach(c => {
            custOptions += `<option value="${c.id}" ${existing && existing.customer_id === c.id ? 'selected' : ''}>${c.name}</option>`;
        });
        // Determine initial invoice number
        let initialNumber = '';
        if (existing) {
            initialNumber = existing.number;
        } else {
            const prefix = isQuote ? 'QT' : 'INV';
            initialNumber = prefix + '-' + (Date.now().toString().slice(-6));
        }
        // Default CGST/SGST rates
        const defaultCGST = existing ? existing.cgst_rate : 9;
        const defaultSGST = existing ? existing.sgst_rate : 9;
        const formHtml = `
            <form id="invoiceForm">
                <input type="hidden" name="id" value="${existing ? existing.id : ''}">
                <input type="hidden" name="type" value="${type}">
                <div class="form-row">
                    <label for="invNumber">${isQuote ? 'Quotation No.' : 'Invoice No.'}</label>
                    <input type="text" id="invNumber" name="number" value="${initialNumber}" required>
                </div>
                <div class="form-row">
                    <label for="invDate">Date</label>
                    <input type="date" id="invDate" name="date" value="${existing ? existing.date : new Date().toISOString().split('T')[0]}" required>
                </div>
                <div class="form-row">
                    <label for="invDue">${isQuote ? 'Expiry Date' : 'Due Date'}</label>
                    <!-- Due/expiry date is optional; leaving it blank will not block saving -->
                    <input type="date" id="invDue" name="due" value="${existing ? existing.due_date : ''}">
                </div>
                <div class="form-row">
                    <label for="invPlace">Place of Supply</label>
                    <input type="text" id="invPlace" name="place" value="${existing ? existing.place_of_supply : 'West Bengal (19)'}" required>
                </div>
                <div class="form-row">
                    <label for="invCustomer">Customer</label>
                    <select id="invCustomer" name="customer" required>
                        ${custOptions}
                    </select>
                </div>
                <div class="full-row">
                    <label for="invSubject">Subject</label>
                    <input type="text" id="invSubject" name="subject" value="${existing ? existing.subject || '' : ''}">
                </div>
                <div class="full-row">
                    <label for="invNotes">Notes</label>
                    <textarea id="invNotes" name="notes">${existing ? existing.notes || '' : ''}</textarea>
                </div>
                <div class="form-row">
                    <label for="cgstRate">CGST Rate (%)</label>
                    <input type="number" id="cgstRateInput" name="cgst" value="${defaultCGST}" step="0.01" required>
                </div>
                <div class="form-row">
                    <label for="sgstRate">SGST Rate (%)</label>
                    <input type="number" id="sgstRateInput" name="sgst" value="${defaultSGST}" step="0.01" required>
                </div>
                <div class="full-row">
                    <label>Items</label>
                    <table class="data-table items-table" id="invItemsTable">
                        <thead>
                            <tr>
                                <th>Description</th>
                                <th>HSN/SAC</th>
                                <th>Qty</th>
                                <th>Rate</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody id="invItemsBody"></tbody>
                    </table>
                    <button type="button" class="primary-btn" id="addItemRowBtn">Add Item</button>
                </div>
                <div class="full-row">
                    <div id="invTotals">
                        <p>Sub Total: <span id="formSubTotal">0</span></p>
                        <p>CGST: <span id="formCgstTotal">0</span></p>
                        <p>SGST: <span id="formSgstTotal">0</span></p>
                        <p><strong>Total:</strong> <span id="formGrandTotal">0</span></p>
                    </div>
                </div>
                <div class="form-actions">
                    <button type="submit" class="primary-btn">Save</button>
                    <button type="button" class="primary-btn" id="cancelInvoiceForm">Cancel</button>
                </div>
            </form>
        `;
        container.innerHTML = formHtml;
        // Pre-populate items if editing
        const itemsBody = document.getElementById('invItemsBody');
        function addItemRow(item) {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><textarea class="desc" required>${item ? item.description : ''}</textarea></td>
                <td><input type="text" class="hsn" value="${item ? item.hsn : ''}" required></td>
                <td><input type="number" class="qty" value="${item ? item.qty : 1}" min="0" step="0.01" required></td>
                <td><input type="number" class="rate" value="${item ? item.rate : 0}" min="0" step="0.01" required></td>
                <td><button type="button" class="small-btn delete-row">Delete</button></td>
            `;
            itemsBody.appendChild(tr);
            // Attach delete
            tr.querySelector('.delete-row').addEventListener('click', () => {
                itemsBody.removeChild(tr);
                updateTotals();
            });
            // Attach change listeners
            tr.querySelector('.qty').addEventListener('input', updateTotals);
            tr.querySelector('.rate').addEventListener('input', updateTotals);
        }
        if (existing && existing.items) {
            existing.items.forEach(item => addItemRow(item));
        }
        if (!existing || (existing && existing.items.length === 0)) {
            // Always start with one row
            addItemRow();
        }
        document.getElementById('addItemRowBtn').addEventListener('click', () => {
            addItemRow();
        });
        // Update totals whenever tax rates change
        document.getElementById('cgstRateInput').addEventListener('input', updateTotals);
        document.getElementById('sgstRateInput').addEventListener('input', updateTotals);
        function updateTotals() {
            let sub = 0;
            const rows = Array.from(document.querySelectorAll('#invItemsBody tr'));
            rows.forEach(row => {
                const qty = parseFloat(row.querySelector('.qty').value) || 0;
                const rate = parseFloat(row.querySelector('.rate').value) || 0;
                sub += qty * rate;
            });
            const cgstRate = parseFloat(document.getElementById('cgstRateInput').value) || 0;
            const sgstRate = parseFloat(document.getElementById('sgstRateInput').value) || 0;
            const cgstAmt = sub * cgstRate / 100;
            const sgstAmt = sub * sgstRate / 100;
            const grand = sub + cgstAmt + sgstAmt;
            document.getElementById('formSubTotal').textContent = sub.toFixed(2);
            document.getElementById('formCgstTotal').textContent = cgstAmt.toFixed(2);
            document.getElementById('formSgstTotal').textContent = sgstAmt.toFixed(2);
            document.getElementById('formGrandTotal').textContent = grand.toFixed(2);
        }
        updateTotals();
        // Cancel handler
        document.getElementById('cancelInvoiceForm').addEventListener('click', () => {
            container.style.display = 'none';
            container.innerHTML = '';
        });
        // Submit handler
        document.getElementById('invoiceForm').addEventListener('submit', e => {
            e.preventDefault();
            // Build invoice object
            const formEl = e.target;
            const formData = new FormData(formEl);
            const recordId = formData.get('id');
            const obj = {
                id: recordId || generateId(isQuote ? 'q' : 'i'),
                type: type,
                number: formData.get('number').trim(),
                customer_id: formData.get('customer'),
                date: formData.get('date'),
                due_date: formData.get('due'),
                place_of_supply: formData.get('place'),
                subject: formData.get('subject').trim(),
                notes: formData.get('notes').trim(),
                cgst_rate: parseFloat(formData.get('cgst')) || 0,
                sgst_rate: parseFloat(formData.get('sgst')) || 0,
                items: [],
                total: 0,
                work_completed: existing ? existing.work_completed : false
            };
            // Collect items
            // Build items and compute subtotals
            let subTotal = 0;
            Array.from(document.querySelectorAll('#invItemsBody tr')).forEach(row => {
                const desc = row.querySelector('.desc').value.trim();
                const hsn = row.querySelector('.hsn').value.trim();
                const qty = parseFloat(row.querySelector('.qty').value) || 0;
                const rate = parseFloat(row.querySelector('.rate').value) || 0;
                obj.items.push({ description: desc, hsn: hsn, qty: qty, rate: rate });
                subTotal += qty * rate;
            });
            const cgstAmt = subTotal * (obj.cgst_rate / 100);
            const sgstAmt = subTotal * (obj.sgst_rate / 100);
            obj.total = subTotal + cgstAmt + sgstAmt;
            // Save or update
            if (recordId) {
                if (isQuote) {
                    const idx = data.quotes.findIndex(q => q.id === recordId);
                    if (idx > -1) data.quotes[idx] = obj;
                } else {
                    const idx = data.invoices.findIndex(i => i.id === recordId);
                    if (idx > -1) data.invoices[idx] = obj;
                }
            } else {
                if (isQuote) {
                    data.quotes.push(obj);
                } else {
                    data.invoices.push(obj);
                }
            }
            saveData();
            // Re-render lists
            renderInvoices();
            renderQuotes();
            renderDashboard();
            // Hide form
            container.style.display = 'none';
            container.innerHTML = '';
        });
    }

    /**
     * Display the meeting form for creating or editing a meeting.
     */
    function openMeetingForm(id) {
        const container = document.getElementById('meetingFormContainer');
        container.style.display = 'block';
        const existing = id ? data.meetings.find(m => m.id === id) : null;
        // Build customer options
        let custOptions = '<option value="">Select customer</option>';
        data.customers.forEach(c => {
            custOptions += `<option value="${c.id}" ${existing && existing.customer_id === c.id ? 'selected' : ''}>${c.name}</option>`;
        });
        const formHtml = `
            <form id="meetingForm">
                <input type="hidden" name="id" value="${existing ? existing.id : ''}">
                <div class="form-row">
                    <label for="meetCustomer">Customer</label>
                    <select id="meetCustomer" name="customer" required>
                        ${custOptions}
                    </select>
                </div>
                <div class="form-row">
                    <label for="meetDatetime">Date &amp; Time</label>
                    <input type="datetime-local" id="meetDatetime" name="datetime" value="${existing ? existing.datetime : ''}" required>
                </div>
                <div class="full-row">
                    <label for="meetDesc">Description / Agenda</label>
                    <textarea id="meetDesc" name="description" required>${existing ? existing.description : ''}</textarea>
                </div>
                <div class="form-actions">
                    <button type="submit" class="primary-btn">Save</button>
                    <button type="button" class="primary-btn" id="cancelMeetingForm">Cancel</button>
                </div>
            </form>
        `;
        container.innerHTML = formHtml;
        // Cancel
        document.getElementById('cancelMeetingForm').addEventListener('click', () => {
            container.style.display = 'none';
            container.innerHTML = '';
        });
        document.getElementById('meetingForm').addEventListener('submit', e => {
            e.preventDefault();
            const formData = new FormData(e.target);
            const obj = {
                id: formData.get('id') || generateId('m'),
                customer_id: formData.get('customer'),
                datetime: formData.get('datetime'),
                description: formData.get('description').trim()
            };
            if (formData.get('id')) {
                const idx = data.meetings.findIndex(m => m.id === obj.id);
                if (idx > -1) data.meetings[idx] = obj;
            } else {
                data.meetings.push(obj);
            }
            saveData();
            renderMeetings();
            container.style.display = 'none';
            container.innerHTML = '';
        });
    }

    /**
     * Initialise the application: attach handlers, render initial views.
     */
    function init() {
        // Navigation click handlers
        document.querySelectorAll('.nav-menu a').forEach(link => {
            link.addEventListener('click', e => {
                e.preventDefault();
                const sectionName = link.dataset.section;
                showSection(sectionName);
                // update active class
                document.querySelectorAll('.nav-menu a').forEach(a => a.classList.remove('active'));
                link.classList.add('active');
            });
        });
        // Default active nav
        const defaultNav = document.querySelector('.nav-menu a[data-section="dashboard"]');
        if (defaultNav) defaultNav.classList.add('active');
        // Add button handlers
        document.getElementById('addCustomerBtn').addEventListener('click', () => openCustomerForm());
        document.getElementById('addInvoiceBtn').addEventListener('click', () => openInvoiceForm('invoice'));
        document.getElementById('addQuoteBtn').addEventListener('click', () => openInvoiceForm('quote'));
        document.getElementById('addMeetingBtn').addEventListener('click', () => openMeetingForm());
        // Render initial
        renderCustomers();
        renderInvoices();
        renderQuotes();
        renderMeetings();
        renderDashboard();
    }
    // Kick off
    document.addEventListener('DOMContentLoaded', init);
})();