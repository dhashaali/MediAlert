(() => {
  const TOKEN_KEY = "medialert_token";
  const USER_KEY = "medialert_user";
  const categories = ["Tablet", "Syrup", "Injection", "Ointment", "Capsule"];
  let medicines = [];
  let reminders = [];

  const escapeHtml = (value) => String(value == null ? "" : value)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#039;");

  const readUser = () => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || "null");
    } catch (error) {
      return null;
    }
  };

  function showAlert(element, message, type) {
    if (!element) return;
    element.className = `alert alert-${type || "danger"}`;
    element.textContent = message;
    element.classList.remove("d-none");
  }

  function hideAlert(element) {
    if (element) element.classList.add("d-none");
  }

  async function api(url, options) {
    const request = options || {};
    const headers = Object.assign({}, request.headers || {});
    if (request.body && typeof request.body !== "string") {
      headers["Content-Type"] = "application/json";
      request.body = JSON.stringify(request.body);
    }
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(url, Object.assign({}, request, { headers }));
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) {
      if (response.status === 401 && token) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        window.location.assign("/login.html");
      }
      throw new Error(data.error || "The request could not be completed.");
    }
    return data;
  }

  function saveSession(data) {
    localStorage.setItem(TOKEN_KEY, data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    window.location.assign(data.user.role === "shopkeeper" ? "/shopkeeper.html" : "/customer.html");
  }

  function initAuth() {
    document.querySelectorAll("[data-toggle-password]").forEach((button) => {
      button.addEventListener("click", () => {
        const field = document.getElementById(button.dataset.togglePassword);
        const showing = field.type === "text";
        field.type = showing ? "password" : "text";
        button.setAttribute("aria-label", showing ? "Show password" : "Hide password");
        button.innerHTML = `<i class="bi bi-eye${showing ? "" : "-slash"}"></i>`;
      });
    });

    const loginForm = document.getElementById("login-form");
    if (loginForm) {
      loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const alert = document.getElementById("auth-alert");
        hideAlert(alert);
        const button = loginForm.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
          const result = await api("/api/login", {
            method: "POST",
            body: {
              email: loginForm.email.value,
              password: loginForm.password.value,
              role: loginForm.role.value
            }
          });
          saveSession(result);
        } catch (error) {
          showAlert(alert, error.message, "danger");
        } finally {
          button.disabled = false;
        }
      });
    }

    const registerForm = document.getElementById("register-form");
    if (registerForm) {
      registerForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const alert = document.getElementById("auth-alert");
        hideAlert(alert);
        if (registerForm.password.value !== registerForm["confirm-password"].value) {
          showAlert(alert, "Your passwords do not match.", "danger");
          return;
        }
        if (registerForm.password.value.length < 8) {
          showAlert(alert, "Password must be at least 8 characters.", "danger");
          return;
        }
        const button = registerForm.querySelector('button[type="submit"]');
        button.disabled = true;
        try {
          await api("/api/register", {
            method: "POST",
            body: {
              name: registerForm.elements.namedItem("name").value,
              email: registerForm.email.value,
              password: registerForm.password.value,
              phone: registerForm.phone.value,
              role: registerForm.role.value
            }
          });
          window.location.assign("/login.html?registered=1");
        } catch (error) {
          showAlert(alert, error.message, "danger");
        } finally {
          button.disabled = false;
        }
      });
    }

    if (new URLSearchParams(window.location.search).get("registered") === "1") {
      showAlert(document.getElementById("auth-alert"), "Your account is ready. Sign in to continue.", "success");
    }
  }

  function requirePageRole() {
    const page = document.body.dataset.requiredRole;
    if (!page) return true;
    const token = localStorage.getItem(TOKEN_KEY);
    const user = readUser();
    if (!token || !user) {
      window.location.replace("/login.html");
      return false;
    }
    if (user.role !== page) {
      window.location.replace(user.role === "shopkeeper" ? "/shopkeeper.html" : "/customer.html");
      return false;
    }
    document.querySelectorAll("[data-user-name]").forEach((node) => {
      node.textContent = user.name;
    });
    document.querySelectorAll("[data-logout]").forEach((button) => {
      button.addEventListener("click", () => {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
        window.location.assign("/login.html");
      });
    });
    return true;
  }

  function localDate(date) {
    const parts = String(date).slice(0, 10).split("-").map(Number);
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }

  function daysUntil(date) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round((localDate(date).getTime() - now.getTime()) / 86400000);
  }

  function formatDate(date) {
    return localDate(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  }

  function expiryStatus(medicine) {
    const days = daysUntil(medicine.expiry_date);
    if (days < 0) return { key: "expired", label: "Expired", days };
    if (days <= 7) return { key: "urgent", label: days === 0 ? "Expires today" : `In ${days} day${days === 1 ? "" : "s"}`, days };
    if (days <= 30) return { key: "soon", label: `In ${days} days`, days };
    return { key: "safe", label: "Safe", days };
  }

  function money(price) {
    return Number(price).toLocaleString("en-IN", { style: "currency", currency: "INR" });
  }

  function medicineIcon(category) {
    const icons = {
      Tablet: "bi-capsule", Syrup: "bi-prescription2", Injection: "bi-eyedropper",
      Ointment: "bi-bandaid", Capsule: "bi-capsule-pill"
    };
    return icons[category] || "bi-capsule";
  }

  function setToday() {
    const element = document.getElementById("today-label");
    if (element) element.textContent = new Date().toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  async function initShopkeeper() {
    setToday();
    document.getElementById("medicine-form").addEventListener("submit", saveMedicine);
    document.getElementById("cancel-edit").addEventListener("click", resetMedicineForm);
    document.getElementById("inventory-search").addEventListener("input", renderInventory);
    document.getElementById("inventory-category").addEventListener("change", renderInventory);
    document.getElementById("inventory-expiry").addEventListener("change", renderInventory);
    document.getElementById("inventory-body").addEventListener("click", handleInventoryAction);
    document.getElementById("reminder-list").addEventListener("click", handleReminderAction);
    await loadShopkeeperData();
  }

  async function loadShopkeeperData() {
    const alert = document.getElementById("page-alert");
    try {
      const results = await Promise.all([
        api("/api/medicines"),
        api("/api/medicines/expiring-soon")
      ]);
      medicines = results[0];
      reminders = results[1];
      hideAlert(alert);
      renderStats();
      renderInventory();
      renderReminders();
    } catch (error) {
      showAlert(alert, error.message, "danger");
    }
  }

  function renderStats() {
    const expired = medicines.filter((item) => daysUntil(item.expiry_date) < 0).length;
    const week = medicines.filter((item) => {
      const days = daysUntil(item.expiry_date);
      return days >= 0 && days <= 7;
    }).length;
    const month = medicines.filter((item) => {
      const days = daysUntil(item.expiry_date);
      return days >= 0 && days <= 30;
    }).length;
    document.getElementById("total-count").textContent = medicines.length;
    document.getElementById("week-count").textContent = week;
    document.getElementById("month-count").textContent = month;
    document.getElementById("expired-count").textContent = expired;
  }

  function renderInventory() {
    const query = document.getElementById("inventory-search").value.trim().toLowerCase();
    const category = document.getElementById("inventory-category").value;
    const expiry = document.getElementById("inventory-expiry").value;
    const filtered = medicines.filter((medicine) => {
      const status = expiryStatus(medicine);
      const matchText = `${medicine.name} ${medicine.batch_no}`.toLowerCase().includes(query);
      const matchCategory = !category || medicine.category === category;
      const matchExpiry = !expiry
        || (expiry === "expired" && status.key === "expired")
        || (expiry === "7" && status.days >= 0 && status.days <= 7)
        || (expiry === "30" && status.days >= 0 && status.days <= 30)
        || (expiry === "safe" && status.days > 30);
      return matchText && matchCategory && matchExpiry;
    });
    document.getElementById("inventory-count").textContent = `${filtered.length} item${filtered.length === 1 ? "" : "s"}`;
    document.getElementById("inventory-empty").classList.toggle("d-none", filtered.length > 0);
    document.getElementById("inventory-body").innerHTML = filtered.map((medicine) => {
      const status = expiryStatus(medicine);
      const stockClass = Number(medicine.quantity) === 0 ? "text-danger" : Number(medicine.quantity) <= 10 ? "text-warning" : "";
      return `<tr>
        <td><div class="table-medicine-name">${escapeHtml(medicine.name)}</div><div class="table-subtext">Batch ${escapeHtml(medicine.batch_no)}</div></td>
        <td><span class="category-pill">${escapeHtml(medicine.category)}</span></td>
        <td class="${stockClass} fw-semibold">${escapeHtml(medicine.quantity)}</td>
        <td>${escapeHtml(money(medicine.price))}</td>
        <td>${escapeHtml(formatDate(medicine.expiry_date))}</td>
        <td><span class="status-pill status-${status.key}">${escapeHtml(status.label)}</span></td>
        <td class="text-end text-nowrap"><button class="action-btn edit-action" data-action="edit" data-id="${medicine.id}" aria-label="Edit ${escapeHtml(medicine.name)}"><i class="bi bi-pencil"></i></button><button class="action-btn delete-action" data-action="delete" data-id="${medicine.id}" aria-label="Delete ${escapeHtml(medicine.name)}"><i class="bi bi-trash3"></i></button></td>
      </tr>`;
    }).join("");
  }

  function renderReminders() {
    const list = document.getElementById("reminder-list");
    document.getElementById("reminder-empty").classList.toggle("d-none", reminders.length > 0);
    list.innerHTML = reminders.map((medicine) => {
      const days = daysUntil(medicine.expiry_date);
      const expiryText = days === 0 ? "Expires today" : `${days} day${days === 1 ? "" : "s"} left`;
      return `<div class="reminder-item">
        <div class="reminder-item-icon"><i class="bi ${medicineIcon(medicine.category)}"></i></div>
        <div class="reminder-item-info"><strong>${escapeHtml(medicine.name)}</strong><span>${escapeHtml(expiryText)} · ${escapeHtml(formatDate(medicine.expiry_date))}</span></div>
        <button class="btn-remind" data-reminder-id="${medicine.id}" aria-label="Send reminder for ${escapeHtml(medicine.name)}"><i class="bi bi-bell me-1"></i>Send reminder</button>
      </div>`;
    }).join("");
  }

  function medicineFormValues() {
    return {
      name: document.getElementById("medicine-name").value,
      batch_no: document.getElementById("batch-no").value,
      category: document.getElementById("category").value,
      quantity: document.getElementById("quantity").value,
      price: document.getElementById("price").value,
      mfg_date: document.getElementById("mfg-date").value,
      expiry_date: document.getElementById("expiry-date").value,
      supplier: document.getElementById("supplier").value,
      description: document.getElementById("description").value,
      dosage: document.getElementById("dosage").value,
      how_to_use: document.getElementById("how-to-use").value,
      side_effects: document.getElementById("side-effects").value
    };
  }

  async function saveMedicine(event) {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const id = document.getElementById("medicine-id").value;
    const button = document.getElementById("save-medicine");
    const alert = document.getElementById("page-alert");
    button.disabled = true;
    try {
      await api(id ? `/api/medicines/${id}` : "/api/medicines", {
        method: id ? "PUT" : "POST",
        body: medicineFormValues()
      });
      resetMedicineForm();
      await loadShopkeeperData();
      showAlert(alert, id ? "Medicine updated successfully." : "Medicine added successfully.", "success");
    } catch (error) {
      showAlert(alert, error.message, "danger");
    } finally {
      button.disabled = false;
    }
  }

  function resetMedicineForm() {
    document.getElementById("medicine-form").reset();
    document.getElementById("medicine-id").value = "";
    document.getElementById("medicine-form-title").textContent = "Add a medicine";
    document.getElementById("save-medicine").innerHTML = '<i class="bi bi-plus-lg me-2"></i>Add medicine';
    document.getElementById("cancel-edit").classList.add("d-none");
  }

  function editMedicine(id) {
    const medicine = medicines.find((item) => String(item.id) === String(id));
    if (!medicine) return;
    document.getElementById("medicine-id").value = medicine.id;
    document.getElementById("medicine-name").value = medicine.name;
    document.getElementById("batch-no").value = medicine.batch_no;
    document.getElementById("category").value = medicine.category;
    document.getElementById("quantity").value = medicine.quantity;
    document.getElementById("price").value = medicine.price;
    document.getElementById("mfg-date").value = String(medicine.mfg_date).slice(0, 10);
    document.getElementById("expiry-date").value = String(medicine.expiry_date).slice(0, 10);
    document.getElementById("supplier").value = medicine.supplier || "";
    document.getElementById("description").value = medicine.description || "";
    document.getElementById("dosage").value = medicine.dosage || "";
    document.getElementById("how-to-use").value = medicine.how_to_use || "";
    document.getElementById("side-effects").value = medicine.side_effects || "";
    document.getElementById("medicine-form-title").textContent = "Edit medicine";
    document.getElementById("save-medicine").innerHTML = '<i class="bi bi-check2 me-2"></i>Save changes';
    document.getElementById("cancel-edit").classList.remove("d-none");
    document.getElementById("medicine-form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function handleInventoryAction(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    if (button.dataset.action === "edit") {
      editMedicine(button.dataset.id);
      return;
    }
    const medicine = medicines.find((item) => String(item.id) === button.dataset.id);
    if (!medicine || !window.confirm(`Delete ${medicine.name} from your inventory?`)) return;
    try {
      await api(`/api/medicines/${medicine.id}`, { method: "DELETE" });
      await loadShopkeeperData();
      showAlert(document.getElementById("page-alert"), "Medicine deleted successfully.", "success");
    } catch (error) {
      showAlert(document.getElementById("page-alert"), error.message, "danger");
    }
  }

  async function handleReminderAction(event) {
    const button = event.target.closest("[data-reminder-id]");
    if (!button) return;
    button.disabled = true;
    try {
      const result = await api(`/api/medicines/${button.dataset.reminderId}/reminder`, { method: "POST", body: {} });
      showAlert(document.getElementById("page-alert"), result.message, "success");
    } catch (error) {
      showAlert(document.getElementById("page-alert"), error.message, "danger");
    } finally {
      button.disabled = false;
    }
  }

  async function initCustomer() {
    document.getElementById("catalog-search").addEventListener("input", (event) => {
      document.getElementById("catalog-search-nav").value = event.target.value;
      renderCatalog();
    });
    document.getElementById("catalog-search-nav").addEventListener("input", (event) => {
      document.getElementById("catalog-search").value = event.target.value;
      renderCatalog();
    });
    document.getElementById("catalog-category").addEventListener("change", renderCatalog);
    document.getElementById("catalog-sort").addEventListener("change", renderCatalog);
    document.getElementById("catalog-grid").addEventListener("click", handleCatalogClick);
    try {
      medicines = await api("/api/medicines");
      renderCatalog();
    } catch (error) {
      showAlert(document.getElementById("page-alert"), error.message, "danger");
    }
  }

  function renderCatalog() {
    const query = document.getElementById("catalog-search").value.trim().toLowerCase();
    const category = document.getElementById("catalog-category").value;
    const sort = document.getElementById("catalog-sort").value;
    const filtered = medicines.filter((medicine) =>
      medicine.name.toLowerCase().includes(query) && (!category || medicine.category === category));
    if (sort === "price-low") filtered.sort((a, b) => Number(a.price) - Number(b.price));
    if (sort === "price-high") filtered.sort((a, b) => Number(b.price) - Number(a.price));
    if (sort === "expiry") filtered.sort((a, b) => localDate(a.expiry_date) - localDate(b.expiry_date));
    if (sort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));

    document.getElementById("catalog-count").textContent = `${filtered.length} medicine${filtered.length === 1 ? "" : "s"}`;
    document.getElementById("catalog-empty").classList.toggle("d-none", filtered.length > 0);
    document.getElementById("catalog-grid").innerHTML = filtered.map((medicine) => {
      const days = daysUntil(medicine.expiry_date);
      const stockLabel = Number(medicine.quantity) <= 10 ? "Low stock" : "In stock";
      return `<div class="col-sm-6 col-xl-4">
        <button class="medicine-card" type="button" data-medicine-id="${medicine.id}" aria-label="View details for ${escapeHtml(medicine.name)}">
          <div class="medicine-card-top"><div class="medicine-icon"><i class="bi ${medicineIcon(medicine.category)}"></i></div><span class="category-pill">${escapeHtml(medicine.category)}</span></div>
          <h2>${escapeHtml(medicine.name)}</h2><p class="medicine-card-batch">Batch ${escapeHtml(medicine.batch_no)}</p>
          <div class="medicine-card-meta"><span><i class="bi bi-box-seam"></i>${escapeHtml(medicine.quantity)} in stock</span><span class="${Number(medicine.quantity) <= 10 ? "low-stock" : "in-stock"}">${stockLabel}</span></div>
          <div class="medicine-card-bottom"><strong>${escapeHtml(money(medicine.price))}</strong><span class="${days <= 7 ? "expiry-soon" : ""}"><i class="bi bi-calendar-event me-1"></i>${escapeHtml(formatDate(medicine.expiry_date))}</span></div>
        </button>
      </div>`;
    }).join("");
  }

  async function handleCatalogClick(event) {
    const card = event.target.closest("[data-medicine-id]");
    if (!card) return;
    try {
      const medicine = await api(`/api/medicines/${card.dataset.medicineId}`);
      showMedicineDetails(medicine);
    } catch (error) {
      showAlert(document.getElementById("page-alert"), error.message, "danger");
    }
  }

  function showMedicineDetails(medicine) {
    document.getElementById("modal-category").textContent = medicine.category;
    document.getElementById("modal-title").textContent = medicine.name;
    const lowStock = Number(medicine.quantity) <= 10;
    const detailRows = [
      ["Batch number", medicine.batch_no],
      ["Manufactured", formatDate(medicine.mfg_date)],
      ["Expiry date", formatDate(medicine.expiry_date)],
      ["Supplier", medicine.supplier || "Not specified"],
      ["Dosage", medicine.dosage || "Not specified"],
      ["How to use", medicine.how_to_use || "Follow the directions provided by your healthcare professional."]
    ];
    document.getElementById("modal-body").innerHTML = `
      <div class="modal-price-row"><span>Price</span><strong>${escapeHtml(money(medicine.price))}</strong><span class="stock-state ${lowStock ? "low-stock" : "in-stock"}"><i class="bi ${lowStock ? "bi-exclamation-circle" : "bi-check-circle"} me-1"></i>${lowStock ? "Low stock" : "In stock"} · ${escapeHtml(medicine.quantity)} available</span></div>
      <div class="detail-grid">${detailRows.map(([label, value]) => `<div class="detail-cell"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`).join("")}</div>
      <div class="detail-copy"><h3>Description</h3><p>${escapeHtml(medicine.description || "No description provided.")}</p></div>
      <div class="detail-copy"><h3>Side effects</h3><p>${escapeHtml(medicine.side_effects || "No side effects information provided. Ask a healthcare professional for advice.")}</p></div>`;
    bootstrap.Modal.getOrCreateInstance(document.getElementById("medicine-modal")).show();
  }

  initAuth();
  if (requirePageRole()) {
    if (document.body.dataset.requiredRole === "shopkeeper") initShopkeeper();
    if (document.body.dataset.requiredRole === "customer") initCustomer();
  }
})();
