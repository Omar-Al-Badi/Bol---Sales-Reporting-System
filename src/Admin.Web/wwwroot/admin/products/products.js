(function () {
  var shared = window.AdminShared;
  var api = shared.api;
  var escapeHtml = shared.escapeHtml;
  var iconEdit = shared.iconEdit;
  var iconDelete = shared.iconDelete;
  var iconButton = shared.iconButton;
  var scrollToForm = shared.scrollToForm;
  var appendFormHeader = shared.appendFormHeader;
  var appendFormActions = shared.appendFormActions;
  var appendFormError = shared.appendFormError;
  var createInlineFormGuard = shared.createInlineFormGuard;

  var productsStatus = document.getElementById("products-status");
  var btnAddProduct = document.getElementById("btn-add-product");
  var panelProducts = document.getElementById("panel-products");

  var products = [];
  var inlineEditId = null;
  var productsCurrentPage = 1;
  var productsTotal = 0;
  var productsPageSize = null;
  var productsInfiniteScroll = null;

  function setStatus(message, isError) {
    productsStatus.textContent = message || "";
    productsStatus.classList.toggle("is-error", !!isError);
  }

  function clearInlineForm() {
    inlineEditId = null;
    window.AdminInlineForm.clearActiveGuard();
  }

  function confirmLeaveInlineForm(message, onProceed) {
    if (!window.AdminInlineForm.hasUnsavedChanges()) {
      onProceed();
      return;
    }
    window.AdminInlineForm.confirmSaveChanges(message).then(function (canProceed) {
      if (canProceed) {
        onProceed();
      }
    });
  }

  function createProductItem(product) {
    var item = document.createElement("article");
    item.className = "admin-item";
    item.dataset.id = String(product.id);
    var actions =
      window.PortalAuthz && window.PortalAuthz.can(window.__ADMIN_ACTOR__, "products", "write")
        ? iconButton("edit", "Edit", iconEdit()) +
          iconButton("delete", "Delete", iconDelete(), true)
        : "";
    item.innerHTML =
      '<div class="admin-item__body">' +
      '<div class="admin-item__title">' +
      escapeHtml(product.name) +
      "</div></div>" +
      '<div class="admin-item__actions">' +
      actions +
      "</div>";
    return item;
  }

  function createProductForm(product) {
    var isEdit = !!product;
    var item = document.createElement("article");
    item.className = "admin-item admin-item--form";
    item.dataset.inlineForm = "product";
    if (isEdit) item.dataset.id = String(product.id);

    var form = document.createElement("form");
    form.className = "admin-item-form__body";
    form.noValidate = true;

    var nameGroup = document.createElement("div");
    nameGroup.className = "form-group";
    nameGroup.innerHTML =
      '<label class="form-label">Product Name <span class="required">*</span></label>' +
      '<input class="form-control" type="text" required autocomplete="off" />';
    var nameInput = nameGroup.querySelector("input");
    nameInput.value = isEdit ? product.name : "";
    form.appendChild(nameGroup);

    var err = appendFormError(form);
    appendFormActions(form);

    function saveProductForm(options) {
      options = options || {};
      err.textContent = "";
      var name = nameInput.value.trim();
      if (!name) {
        err.textContent = "Product name is required";
        return Promise.resolve(false);
      }

      var payload = { name: name };
      var request;
      if (isEdit) {
        payload.id = product.id;
        request = api("/api/admin/products", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        request = api("/api/admin/products", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      return request.then(function (result) {
        if (!result.ok) {
          err.textContent = (result.data && result.data.error) || "Unable to save";
          return false;
        }
        clearInlineForm();
        if (options.silent) {
          return loadProducts().then(function () {
            return true;
          });
        }
        return AdminConfirm.showSuccess({
          title: isEdit ? "Updated" : "Created",
          message: isEdit
            ? 'Product "' + name + '" was updated.'
            : 'Product "' + name + '" was created.',
        }).then(function () {
          return loadProducts().then(function () {
            return true;
          });
        });
      });
    }

    var guard = createInlineFormGuard({
      getSnapshot: function () {
        return { name: nameInput.value.trim() };
      },
      saveSilently: function () {
        return saveProductForm({ silent: true });
      },
    });
    window.AdminInlineForm.setActiveGuard(guard);

    var onCancel = function () {
      guard
        .confirmSaveChanges("You have unsaved changes. Save before closing?")
        .then(function (canClose) {
          if (!canClose) return;
          clearInlineForm();
          renderProducts();
        });
    };
    appendFormHeader(form, isEdit ? "Edit Product" : "Add Product", onCancel);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveProductForm();
    });

    item.appendChild(form);
    return item;
  }

  function resetProductsPaging() {
    productsCurrentPage = 1;
    productsPageSize = null;
  }

  function getProductsPageSize() {
    if (shared.isDesktopAdminList()) return 0;
    if (productsPageSize) return productsPageSize;
    productsPageSize = shared.measureAdminListPageSize(
      document.getElementById("products-list"),
      72
    );
    return productsPageSize;
  }

  function productsHasMore() {
    return !shared.isDesktopAdminList() && products.length < productsTotal;
  }

  function productsInfiniteEnabled() {
    return !shared.isDesktopAdminList() && !inlineEditId;
  }

  function renderProducts(options) {
    options = options || {};
    var list = document.getElementById("products-list");
    var empty = document.getElementById("products-empty");
    if (inlineEditId || !options.append) {
      list.innerHTML = "";
    }

    if (inlineEditId === "new") {
      empty.hidden = true;
      list.appendChild(createProductForm(null));
      scrollToForm(list.querySelector('[data-inline-form="product"]'));
      return;
    }

    if (inlineEditId) {
      var editing = products.find(function (product) {
        return product.id === inlineEditId;
      });
      if (editing) {
        empty.hidden = true;
        list.appendChild(createProductForm(editing));
        scrollToForm(list.querySelector('[data-inline-form="product"]'));
        return;
      }
      clearInlineForm();
    }

    window.AdminInlineForm.clearActiveGuard();
    empty.hidden = productsTotal > 0;
    var fromIndex = options.append ? options.fromIndex || 0 : 0;
    var nodes = products.slice(fromIndex).map(createProductItem);
    if (options.append) {
      shared.appendAdminListItems(list, nodes);
    } else {
      nodes.forEach(function (node) {
        list.appendChild(node);
      });
      if (productsInfiniteEnabled()) shared.ensureAdminListSentinel(list);
    }
  }

  function loadProducts(options) {
    options = options || {};
    var append = !!options.append;
    if (!append) productsCurrentPage = 1;
    var fromIndex = products.length;
    var page = append ? productsCurrentPage + 1 : productsCurrentPage;
    var pageSize = getProductsPageSize();
    var url = shared.buildAdminPagedUrl("/api/admin/products", {
      page: pageSize ? page : undefined,
      pageSize: pageSize || undefined,
    });
    if (!append) {
      shared.setListLoading(document.getElementById("products-list"), true);
    }
    return api(url).then(function (result) {
      shared.setListLoading(document.getElementById("products-list"), false);
      if (result.status === 401 || result.status === 403) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!result.ok) {
        setStatus("Unable to load data", true);
        return;
      }
      var pageProducts = result.data.products || [];
      productsTotal = result.data.total || pageProducts.length;
      if (typeof result.data.page === "number" && result.data.page > 0) {
        productsCurrentPage = result.data.page;
      } else if (append) {
        productsCurrentPage = page;
      }
      if (append) {
        shared.concatAdminListById(products, pageProducts);
        if (products.length === fromIndex) return false;
      } else {
        products = pageProducts;
        productsCurrentPage = pageSize ? productsCurrentPage : 1;
      }
      renderProducts(append ? { append: true, fromIndex: fromIndex } : {});
      setStatus("");
      if (!append && productsInfiniteScroll) return productsInfiniteScroll.refresh();
    });
  }

  window.AdminViews.register({
    path: "/admin/products",
    panelId: "panel-products",
    title: "Products | al Maha Petroleum Products Marketing Company",
    requiredFeature: "products",
    init: function () {
      if (btnAddProduct) {
        btnAddProduct.hidden = !(
          window.PortalAuthz &&
          window.PortalAuthz.can(window.__ADMIN_ACTOR__, "products", "write")
        );
      }
      document
        .getElementById("products-list")
        .addEventListener("click", function (e) {
          var button = e.target.closest("[data-action]");
          if (!button) return;
          var item = button.closest(".admin-item");
          if (!item || item.dataset.inlineForm) return;
          var id = Number(item.dataset.id);
          var product = products.find(function (entry) {
            return entry.id === id;
          });
          if (!product) return;
          var action = button.getAttribute("data-action");
          if (action === "edit") {
            confirmLeaveInlineForm(
              "You have unsaved changes. Save before continuing?",
              function () {
                inlineEditId = product.id;
                renderProducts();
              }
            );
            return;
          }
          if (action === "delete") {
            AdminConfirm.show({
              title: "Delete product",
              message:
                'Are you sure you want to delete product "' +
                product.name +
                '"? This action cannot be undone.',
              successTitle: "Deleted",
              successMessage: 'Product "' + product.name + '" was deleted.',
              onDelete: function () {
                return api("/api/admin/products", {
                  method: "DELETE",
                  body: JSON.stringify({ id: product.id }),
                });
              },
            }).then(function (outcome) {
              if (outcome === "deleted") return loadProducts();
            });
          }
        });

      btnAddProduct.addEventListener("click", function () {
        confirmLeaveInlineForm(
          "You have unsaved changes. Save before continuing?",
          function () {
            inlineEditId = "new";
            renderProducts();
          }
        );
      });

      productsInfiniteScroll = shared.bindAdminListInfiniteScroll({
        getListEl: function () {
          return document.getElementById("products-list");
        },
        isEnabled: productsInfiniteEnabled,
        hasMore: productsHasMore,
        loadMore: function () {
          return loadProducts({ append: true });
        },
      });

      shared.onAdminListDesktopChange(function () {
        if (panelProducts && panelProducts.hidden) return;
        if (inlineEditId) {
          renderProducts();
          return;
        }
        resetProductsPaging();
        loadProducts();
      });
    },
    activate: function () {
      resetProductsPaging();
      return loadProducts();
    },
    deactivate: function () {
      clearInlineForm();
      resetProductsPaging();
      if (productsInfiniteScroll) productsInfiniteScroll.disconnect();
      setStatus("");
    },
  });
})();
